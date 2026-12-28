import {snapgeneToGenbank} from './snapgeneImport';
import {xlsxToCsv} from './xlsxImport';

// Decode the selected local file once. Both drop and File use the same path.
export function readImportFile(file:File):Promise<string>{
  const name=file.name.toLowerCase();
  if(name.endsWith('.dna'))return snapgeneToGenbank(file);
  if(name.endsWith('.xlsx'))return xlsxToCsv(file);
  return file.text();
}
