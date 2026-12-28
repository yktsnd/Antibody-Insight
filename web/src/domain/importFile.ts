import {openCoordinates} from './localCoordinates';
import {snapgeneToGenbank} from './snapgeneImport';
import {xlsxToCsv} from './xlsxImport';

// Decode the selected local file once. Both drop and File use the same path.
export function readImportFile(file:File):Promise<string>{
  const name=file.name.toLowerCase();
  if(name.endsWith('.dna'))return snapgeneToGenbank(file);
  if(name.endsWith('.xlsx'))return xlsxToCsv(file);
  if(/\.(cif|mmcif)$/i.test(name))return openCoordinates(file).then(({project})=>{
    const pdb=project.structures[0]?.embeddedPdb;
    if(!pdb)throw Error('No supported coordinates.');
    return pdb;
  });
  return file.text();
}
