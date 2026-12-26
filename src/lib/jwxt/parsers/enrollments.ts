import * as cheerio from 'cheerio';
import type { EnrollmentCourse } from '@/lib/types';

function findCol(headers: string[], candidates: string[]): number {
  for (const cand of candidates) {
    const exact = headers.findIndex((h) => h === cand);
    if (exact !== -1) return exact;
  }
  for (const cand of candidates) {
    const partial = headers.findIndex((h) => h.includes(cand));
    if (partial !== -1) return partial;
  }
  return -1;
}

export function parseEnrollments(
  html: string,
  defaultTerm: string
): EnrollmentCourse[] {
  const $ = cheerio.load(html);
  const results: EnrollmentCourse[] = [];

  let targetTable = $('#dataList');
  if (targetTable.length === 0) {
    $('table').each((_, tbl) => {
      const text = $(tbl).text();
      if (text.includes('课程名称') && (text.includes('教师') || text.includes('学分'))) {
        targetTable = $(tbl);
        return false;
      }
    });
  }

  if (targetTable.length === 0) return results;

  const rows = targetTable.find('tr');
  if (rows.length < 2) return results;

  const headers = $(rows[0])
    .find('th, td')
    .map((_, el) => $(el).text().replace(/\s+/g, '').trim())
    .get();

  const idxCode = findCol(headers, ['课程编号', '课程代码']);
  const idxName = findCol(headers, ['课程名称']);
  const idxTeacher = findCol(headers, ['任课教师', '授课教师', '教师']);
  const idxCredits = findCol(headers, ['学分']);
  const idxHours = findCol(headers, ['总学时', '学时']);
  const idxType = findCol(headers, ['课程性质']);
  const idxAttr = findCol(headers, ['课程属性']);
  const idxClass = findCol(headers, ['教学班', '课堂名称']);
  const idxTerm = findCol(headers, ['学期', '开课学期']);

  rows.slice(1).each((_, tr) => {
    const cells = $(tr)
      .find('td')
      .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();
    if (cells.length < 3) return;
    if (cells.join('').includes('未查询到数据')) return;

    const courseName = idxName !== -1 ? cells[idxName] || '' : '';
    if (!courseName) return;

    const creditsVal = idxCredits !== -1 ? parseFloat(cells[idxCredits] || '0') : 0;
    const hoursVal = idxHours !== -1 ? parseFloat(cells[idxHours] || '0') : 0;

    results.push({
      courseCode: idxCode !== -1 ? cells[idxCode] || '' : '',
      courseName,
      teacher: idxTeacher !== -1 ? cells[idxTeacher] || '' : '',
      credits: Number.isFinite(creditsVal) ? creditsVal : 0,
      totalHours: Number.isFinite(hoursVal) ? hoursVal : 0,
      courseType: idxType !== -1 ? cells[idxType] || '' : '',
      courseAttr: idxAttr !== -1 ? cells[idxAttr] || '' : '',
      className: idxClass !== -1 ? cells[idxClass] || '' : undefined,
      term: idxTerm !== -1 && cells[idxTerm] ? cells[idxTerm] : defaultTerm,
    });
  });

  return results;
}
