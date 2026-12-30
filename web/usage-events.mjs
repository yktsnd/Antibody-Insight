// This finite vocabulary is shared with the counter. No free-form values.
export const sources = ['direct', 'x', 'qiita', ...Array.from({length:30},(_,i)=>'x'+String(i+1).padStart(2,'0'))];
export const events = [
  'open','first_day','return_day','ready','load_error','example',
  'compare_open','compare_ready','compare_visible','compare_switch','compare_follow',
  'sequence','structure','plot','file_read','file_error'
];
export function valid(body) {
  if(typeof body!=='string' || body.length>32) return false;
  const fields=body.split('.');
  return fields.length===2 && sources.includes(fields[0]) && events.includes(fields[1]);
}
