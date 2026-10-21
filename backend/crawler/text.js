// Cleans extracted text for matching and classification: Unicode NFC, no
// control characters or soft hyphens, words split across PDF line breaks
// joined, spaces collapsed and at most one empty line between paragraphs.
export function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[­​-‍﻿]/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
