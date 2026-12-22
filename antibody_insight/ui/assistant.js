"use strict";
(() => {
  const by = id => document.getElementById(id);
  const api = () => window.pywebview.api;
  const panel = by("assistantPanel"), toggle = by("assistantToggle");
  let session = null, connected = false, busy = false, conversation = [];

  function status(text, state = "") {
    const output = by("assistantStatus");
    output.textContent = text;
    output.dataset.state = state;
  }
  function announceModelState() {
    window.dispatchEvent(new CustomEvent("ai-local-model-state", {detail:{connected}}));
  }
  function updateControls() {
    const context = window.projectUI?.assistantContext?.();
    const mainWindow = context?.windowId === "main";
    toggle.hidden = !mainWindow;
    toggle.disabled = !mainWindow || !context?.session;
    by("assistantInput").disabled = !connected || !context?.session || busy;
    by("assistantSend").disabled = !connected || !context?.session || busy || !by("assistantInput").value.trim();
    by("assistantFindModels").disabled = busy;
    by("assistantConnect").disabled = busy || !by("assistantModel").value;
  }
  function setOpen(open) {
    panel.hidden = !open;
    document.body.classList.toggle("ai-assistant-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }
  function render() {
    const box = by("assistantMessages");
    box.replaceChildren();
    if (!conversation.length) {
      const empty = document.createElement("p");
      empty.className = "assistant-empty";
      empty.textContent = session
        ? "Ask a question about this Project. The assistant can read its evidence and change the current workspace view."
        : "Open a Project and connect a local model to discuss its data and navigate the existing views.";
      box.append(empty);
      return;
    }
    for (const message of conversation) {
      const item = document.createElement("div"), label = document.createElement("strong");
      item.className = "assistant-message";
      item.dataset.role = message.role;
      label.textContent = message.role === "user" ? "You" : "Assistant";
      item.append(label, document.createTextNode(message.content));
      box.append(item);
    }
    box.scrollTop = box.scrollHeight;
  }
  async function loadSettings() {
    try {
      const saved = await api().ai_settings();
      by("assistantEndpoint").value = saved.endpoint || "http://127.0.0.1:11434";
      if (saved.model) status("Saved model: " + saved.model + ". Find models and reconnect to use it.");
    } catch (error) {
      status(error.message || String(error), "error");
    }
    updateControls();
  }
  async function findModels() {
    busy = true; connected = false; updateControls();
    announceModelState();
    status("Checking local Ollama…");
    try {
      const models = await api().ai_models(by("assistantEndpoint").value.trim());
      const select = by("assistantModel");
      select.replaceChildren(new Option(models.length ? "Choose a local model" : "No local models found", ""));
      for (const model of models) select.add(new Option(model, model));
      select.disabled = !models.length;
      if (!models.length) status("No local models found. Ollama cloud models are excluded.", "error");
      else status(models.length + " local model" + (models.length === 1 ? "" : "s") + " found.");
    } catch (error) {
      by("assistantModel").replaceChildren(new Option("Find models first", ""));
      by("assistantModel").disabled = true;
      status(error.message || String(error), "error");
    } finally {
      busy = false; updateControls();
    }
  }
  async function connect() {
    busy = true; connected = false; updateControls();
    announceModelState();
    status("Connecting to the local model…");
    try {
      const result = await api().ai_connect(by("assistantEndpoint").value.trim(), by("assistantModel").value);
      connected = true;
      announceModelState();
      by("assistantMcpEndpoint").value = result.mcp_endpoint;
      by("assistantMcpDetails").hidden = false;
      by("assistantSetup").open = false;
      status("Connected to " + result.model + ". Prompts, project data, and MCP tools stay on this device.", "ready");
    } catch (error) {
      connected = false; announceModelState();
      status(error.message || String(error), "error");
    } finally {
      busy = false; updateControls();
    }
  }
  async function send(event) {
    event.preventDefault();
    const text = by("assistantInput").value.trim();
    const context = window.projectUI?.assistantContext?.();
    if (!text || !connected || !context?.session || busy) return;
    while (conversation.length > 10) conversation.splice(0, 2);
    conversation.push({role:"user", content:text});
    by("assistantInput").value = "";
    render();
    busy = true; updateControls();
    status("Working with the local model…");
    try {
      await window.projectUI.flushAssistantView();
      const answer = await api().ai_chat(context.session, conversation.map(item => ({...item})));
      conversation.push({role:"assistant", content:String(answer || "The local model returned an empty response.")});
      render();
      status("Ready · " + by("assistantModel").value, "ready");
    } catch (error) {
      status(error.message || String(error), "error");
    } finally {
      busy = false; updateControls();
    }
  }

  toggle.addEventListener("click", () => {
    if (toggle.disabled) return;
    setOpen(panel.hidden);
    if (!panel.hidden) by("assistantInput").focus();
  });
  by("assistantClose").addEventListener("click", () => {
    setOpen(false);
    toggle.focus();
  });
  by("assistantFindModels").addEventListener("click", () => findModels());
  by("assistantConnect").addEventListener("click", () => connect());
  by("assistantMcpCopy").addEventListener("click", async () => {
    const endpoint = by("assistantMcpEndpoint");
    try {
      await navigator.clipboard.writeText(endpoint.value);
      status("MCP URL copied. It works only while Antibody Insight is open.", "ready");
    } catch {
      endpoint.focus(); endpoint.select();
      status("MCP URL selected. Copy it to a trusted local MCP client.");
    }
  });
  by("assistantModel").addEventListener("change", updateControls);
  by("assistantEndpoint").addEventListener("input", () => {
    connected = false;
    announceModelState();
    by("assistantModel").replaceChildren(new Option("Find models first", ""));
    by("assistantModel").disabled = true;
    status("Find models at the new local address before connecting.");
    updateControls();
  });
  by("assistantInput").addEventListener("input", updateControls);
  by("assistantForm").addEventListener("submit", send);
  by("assistantInput").addEventListener("keydown", event => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      by("assistantForm").requestSubmit();
    }
  });
  window.addEventListener("ai-project-loaded", event => {
    const next = event.detail?.session || null;
    if (next !== session) {
      session = next;
      conversation = [];
      render();
    }
    updateControls();
  });
  window.addEventListener("pywebviewready", () => loadSettings());

  // === LLM Workspace Navigation (Planned) ===
  // When connected to a local LLM via MCP/Ollama:
  // 1. User types natural language query in assistant panel
  // 2. LLM receives: project structure (candidates, metrics, components)
  // 3. LLM returns: workspace operation sequence
  // 4. Operations map to existing workbench functions:
  //    - selectCandidate(id) → candidate selection
  //    - setMetric(metric) → plot axis change
  //    - setStructureStyle(style) → structure display
  //    - focusResidue(position) → residue highlight
  // 5. Fallback: command palette (Feature #7) for non-LLM navigation
  //
  // MCP tool definitions needed:
  //   - get_project_summary → {candidates, metrics, structures}
  //   - set_workspace_view → {candidate, metric, style, position}
  //   - get_current_view → current state for context

  /**
   * Parse an LLM response into workspace operations.
   * @param {object} response - Expected format: { operations: [{type: "selectCandidate", args: {id: "..."}}] }
   * @returns {Array} Parsed operations (empty until implemented)
   */
  function mapLlmResponseToOperations(response) {
    // TODO: Parse LLM response into workspace operations
    // Expected response format: { operations: [{type: "selectCandidate", args: {id: "..."}}] }
    // Supported operation types (planned):
    //   "selectCandidate" → navigate to a candidate row
    //   "setMetric"       → change the Y-axis metric
    //   "setXMetric"      → change the X-axis metric
    //   "setStructureStyle" → change structure rendering (Stick, Cartoon, Sphere, Surface)
    //   "focusResidue"    → highlight a specific residue position
    //   "setPlotStyle"    → switch between Bar, Box, Dist, Profile views
    //   "openPane"        → show/maximize a specific workspace pane
    console.log('LLM navigation placeholder:', response);
    return [];
  }
})();
