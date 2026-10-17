/** Escapes LIKE wildcards in user input. */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');
