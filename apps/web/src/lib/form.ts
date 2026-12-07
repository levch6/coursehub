/** A text field of a form; '' when it is absent (a file input would give a File: none here). */
export function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}
