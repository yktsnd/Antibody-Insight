/** Local-only card. Draw an explicit selection, never the page or the user's screen. */
export interface PanelImage {
  png?: string;
  caption: string;
}
export type PanelCapture = () => Promise<PanelImage>;

interface Observation {
  title: string;
  candidate: string;
  component: string;
  sequence: string;
  position: number;
  rangeAnchor?: number;
  numbering: string;
  compare?: string;
  plot: PanelImage;
  structure: PanelImage;
}

async function decode(panel: PanelImage) {
  if (!panel.png) return null;
  if (!panel.png.startsWith('data:image/png;base64,')) throw Error('Invalid panel image');
  const image = new Image();
  image.src = panel.png;
  await image.decode();
  return image;
}

export async function observationPng(data: Observation): Promise<string> {
  const [plot, structure] = await Promise.all([decode(data.plot), decode(data.structure)]);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas unavailable');
  const font = (size: number, bold = false) => (bold ? '600 ' : '') + size + 'px "Segoe UI", sans-serif';
  function wrap(text: string, width: number, size: number) {
    if (text.length > 4096) throw Error('Labels too long to export');
    ctx!.font = font(size, true);
    const lines = [''];
    for (const word of text.split(/(\s+)/)) {
      if (lines.at(-1) && ctx!.measureText(lines.at(-1) + word).width > width) lines.push('');
      for (const char of word) {
        if (ctx!.measureText(lines.at(-1) + char).width > width) lines.push('');
        if (lines.at(-1) || char.trim()) lines[lines.length - 1] += char;
      }
    }
    return lines;
  }
  const labels = wrap(data.candidate + '  /  ' + data.component, 650, 25);
  const compare = data.compare ? wrap('Compare · ' + data.compare, 650, 17) : [];
  const single = !plot || !structure;
  const panelWidth = single ? 1352 : 644;
  const imageHeight = single ? 430 : 366;
  const captions = [data.plot, data.structure].map(p => wrap(p.caption, panelWidth, 17));
  const title = wrap(data.title, 1040, 24);
  const header = 52 + title.length * 31;
  const top = header + Math.max(174, 90 + labels.length * 32 + compare.length * 24);
  canvas.width = 1440;
  const panelHeight = plot || structure ? imageHeight + Math.max(...captions.map(lines => lines.length)) * 24 + 112 : 90;
  canvas.height = top + panelHeight + 60;
  if (canvas.height > 4096) throw Error('Labels too long to export');
  const ink = '#142d40', muted = '#486072', teal = '#08776e';
  function rect(x:number,y:number,w:number,h:number,color:string) {
    ctx!.fillStyle = color;
    ctx!.fillRect(x,y,w,h);
  }
  function text(value:string,x:number,y:number,size:number,color=ink,bold=false) {
    ctx!.font = font(size,bold);
    ctx!.fillStyle = color;
    ctx!.fillText(value,x,y);
  }
  rect(0,0,1440,canvas.height,'#edf3f6');
  rect(0,0,1440,header-14,ink);
  title.forEach((line,i) => text(line,36,43+i*31,24,'#ffffff',true));
  text('Antibody Insight    /    Observation',1110,43,18,'#94e5d6',true);
  for (const x of [20,728]) {
    rect(x,header,692,top-header-14,'#ffffff');
    if (!single || x===20) rect(x,top,panelWidth+48,panelHeight,'#ffffff');
  }
  text('ANTIBODIES',44,header+33,16,teal,true);
  labels.forEach((line,i) => text(line,44,header+75+i*32,25,ink,true));
  compare.forEach((line,i) => text(line,44,header+81+labels.length*32+i*24,17,muted));
  text('SEQUENCES',752,header+33,16,teal,true);
  const {sequence,position} = data;
  if (sequence[position-1]) {
    const lo = Math.min(position,data.rangeAnchor ?? position);
    const hi = Math.max(position,data.rangeAnchor ?? position);
    const range = data.rangeAnchor ? ' · Range '+lo+'–'+hi : '';
    text(sequence[position-1]+position + range + (data.numbering ? '   ·   '+data.numbering : ''),752,header+73,23,ink,true);
    const center = hi-lo < 21 ? Math.floor((lo+hi)/2) : position;
    const start = Math.max(0,Math.min(center-11,sequence.length-21));
    if (hi-lo >= 21) text('Showing '+(start+1)+'–'+(start+21),752,header+151,15,muted);
    for (const [i,letter] of Array.from(sequence.slice(start,start+21)).entries()) {
      const active = i+start+1 === position;
      const x = 752+i*30;
      rect(x,header+93,28,36,active ? teal : i+start+1 >= lo && i+start+1 <= hi ? '#a9e5df' : '#edf3f6');
      text(letter,x+6,header+119,19,active ? '#fff' : ink,true);
    }
  } else text('No residue selected',752,header+79,21,muted);
  [plot, structure].forEach((image,index) => {
    if (!image) {
      const missing = index ? data.structure.caption : data.plot.caption;
      text(missing, (!plot && !structure) ? 44+708*index : 930,top+34,17,muted);
      return;
    }
    const x = single ? 44 : 44+708*index;
    text(index ? 'STRUCTURES' : 'PLOTS',x,top+34,16,teal,true);
    const scale = Math.min(panelWidth/image.width,imageHeight/image.height);
    const w = image.width*scale, h = image.height*scale;
    ctx!.drawImage(image,x+(panelWidth-w)/2,top+50+(imageHeight-h)/2,w,h);
    captions[index].forEach((line,i)=>text(line,x,top+imageHeight+80+i*24,17,muted));
  });
  text('Antibody Insight Web    /    '+new Date().toISOString().slice(0,16).replace('T',' ')+' UTC',28,canvas.height-23,16,muted);
  return canvas.toDataURL('image/png');
}
