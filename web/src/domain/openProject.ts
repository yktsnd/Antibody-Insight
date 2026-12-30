import { addProject } from './localProjectStore';
import { decodeView, viewLimit } from './sharedView';
import { isProjectDataset, normalizeStructureOrigins } from './webviewData';
import { readReference, restoreWorkspaceSelection, serializeSelection, usesReference } from './workspaceSelection';

export const projectFiles = '.json,.aip,.aiview';

export async function loadReference(signal?:AbortSignal) {
  const r = await fetch(import.meta.env.BASE_URL+'references/tap2-clinical-stage.aipref.json',{signal});
  return r.ok ? readReference(await r.arrayBuffer()) : null;
}

// Resolve every input before writing anything. Never turn a mismatched pair into
// a successful project-only open, or import mixed drops into the previous project.
import {count} from '../usage';
export async function openProjectFiles(files:File[]) {
  return saveProjectFiles(files).then(result=>{count('file_read');return result},error=>{count('file_error');throw error});
}

async function saveProjectFiles(files:File[]) {
  const projects = files.filter(f=>/\.(json|aip)$/i.test(f.name));
  const views = files.filter(f=>/\.aiview$/i.test(f.name));
  if (views.length === 1 && files.length === 1)
    throw Error('A view contains no project data. Select it with the matching JSON, or open it from Bookmarks & sharing in your project.');
  if (projects.length !== 1 || views.length > 1 || files.length !== projects.length+views.length)
    throw Error('Choose one Web project JSON and optionally its .aiview file.');
  if (views[0]?.size > viewLimit) throw Error('Invalid Web view file.');
  const data:unknown = JSON.parse(await projects[0].text());
  if (!isProjectDataset(data)) throw Error('Invalid Web project.');
  const {savedSelection,...records}=data as typeof data & {savedSelection?:unknown};
  const project = normalizeStructureOrigins(records);
  let selection:string|undefined;
  if (savedSelection!==undefined && !views.length) {
    if(typeof savedSelection!=='string') throw Error('Invalid saved selection.');
    const view=await restoreWorkspaceSelection(project,{getItem:()=>savedSelection});
    if(!view)throw Error('Snapshot does not match its data or structure files. Open the original project.');
    selection=await serializeSelection(project,view);
  }
  if (views.length) {
    const reference = await loadReference().catch(()=>null);
    const pin = reference && usesReference(project,reference.pkg) ? reference.pin : undefined;
    const view = await decodeView(project,await views[0].text(),pin);
    selection = await serializeSelection(project,view);
  }
  return addProject('local-file',project,selection);
}

export function projectOpenError(error:unknown) {
  if (error instanceof DOMException) return 'Cannot save a separate copy. Check local browser storage.';
  if (error instanceof SyntaxError || error instanceof TypeError) return 'Check the project JSON and Web view file.';
  return error instanceof Error ? error.message : 'Could not open this project.';
}
