import { describe, it, expect } from 'vitest';
import { parseLinks, guessCourseId, toImportRows } from './teamsImport';

const courses = [
  { id: 'c1', code: 'CC', name: 'Cloud Computing' },
  { id: 'c2', code: 'IS', name: 'Information Security' },
  { id: 'c3', code: 'SE', name: 'Software Engineering' },
];

describe('parseLinks', () => {
  it('names a file from its SharePoint address', () => {
    const [item] = parseLinks('https://x.sharepoint.com/sites/TE-IT/Shared%20Documents/General/Unit%201.pdf');
    expect(item).toMatchObject({ title: 'Unit 1.pdf', resourceType: 'document' });
  });

  it('unwraps a Teams file link to the file itself', () => {
    const file = 'https://x.sharepoint.com/sites/TE-IT/Shared%20Documents/Cloud%20Computing/Intro.pptx';
    const link = `https://teams.microsoft.com/l/file/abc?tenantId=1&fileType=pptx&objectUrl=${encodeURIComponent(file)}&threadId=19%3Ax`;
    expect(parseLinks(link)[0]).toMatchObject({ url: file, title: 'Intro.pptx', resourceType: 'document' });
  });

  it('reads the file name of an Office viewer link', () => {
    const link = 'https://x.sharepoint.com/sites/A/_layouts/15/Doc.aspx?sourcedoc=%7B1%7D&file=Lab%20sheet.docx&action=default';
    expect(parseLinks(link)[0]).toMatchObject({ title: 'Lab sheet.docx', resourceType: 'document' });
  });

  it('says what a sharing link holds when it does not name the file', () => {
    expect(parseLinks('https://x.sharepoint.com/:p:/s/TE-IT/EabC123?e=9')[0])
      .toMatchObject({ title: 'Presentation from TE-IT', resourceType: 'document' });
  });

  it('takes several links, a typed name, and drops repeats and trailing punctuation', () => {
    const items = parseLinks('Unit 2 notes - https://x.sharepoint.com/:b:/s/T/E1\nsee https://example.org/a.txt, https://example.org/a.txt.\nnot a link');
    expect(items.map((i) => i.title)).toEqual(['Unit 2 notes', 'a.txt']);
  });
});

describe('guessCourseId', () => {
  it('finds a course by name or by its code in capitals', () => {
    expect(guessCourseId('TE-IT CloudComputing General', courses)).toBe('c1');
    expect(guessCourseId('SE_Unit_3.pdf', courses)).toBe('c3');
  });

  it('does not mistake an ordinary word for a code', () => {
    expect(guessCourseId('What is this.pdf', courses)).toBe('');
  });
});

describe('toImportRows', () => {
  it('leaves out saved links and ones too long to store', () => {
    const items = [
      { url: 'https://a.test/x.pdf', title: 'x', resourceType: 'document', context: 'Cloud Computing' },
      { url: 'https://a.test/saved', title: 's', resourceType: 'link', context: '' },
      { url: `https://a.test/${'y'.repeat(1100)}`, title: 'y', resourceType: 'link', context: '' },
      { url: `https://a.test/long.pdf?${'q'.repeat(1100)}`, title: 'long', resourceType: 'document', context: '' },
    ];
    const result = toImportRows(items, courses, new Set(['https://a.test/saved']));
    expect(result).toMatchObject({ saved: 1, tooLong: 1 });
    expect(result.rows.map((r) => [r.url, r.courseId])).toEqual([['https://a.test/x.pdf', 'c1'], ['https://a.test/long.pdf', '']]);
  });
});
