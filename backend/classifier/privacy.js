// Municipalities are assessed as organisations, never individual people.
// Contact details and personal identity numbers are removed before text is
// sent to the model or stored as evidence; the prompt forbids naming people
// and has the model write [namn] where a quote contains a name.
export const namePlaceholder = '[namn]';

const patterns = [
  [/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu, '[e-post]'],
  [/(?<!\d)(?:19|20)?\d{6}[-+]\d{4}(?!\d)/g, '[personnummer]'],
  [/(?:\+46[\s-]?|(?<![\d-])0)\d{1,3}(?:[\s-]?\d{2,3}){2,4}(?![\d-])/g, '[telefon]'],
];

export const redactPersonalData = (text) => patterns.reduce((value, [pattern, replacement]) => value.replace(pattern, replacement), text ?? '');
