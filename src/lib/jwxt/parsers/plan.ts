import * as cheerio from 'cheerio';
import type { PlanCourse } from '@/lib/types';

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

export function parsePlan(html: string): PlanCourse[] {
  const $ = cheerio.load(html);
  const results: PlanCourse[] = [];

  let targetTable = $('#dataList');
  if (targetTable.length === 0) {
    $('table').each((_, tbl) => {
      const text = $(tbl).text();
      if (text.includes('课程名称') && text.includes('考核方式')) {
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

  const idxIndex = findCol(headers, ['序号']);
  const idxTerm = findCol(headers, ['开课学期', '学期']);
  const idxCode = findCol(headers, ['课程编号', '课程代码']);
  const idxName = findCol(headers, ['课程名称']);
  const idxDept = findCol(headers, ['开课单位', '开课学院']);
  const idxCredits = findCol(headers, ['学分']);
  const idxHours = findCol(headers, ['总学时', '学时']);
  const idxAssess = findCol(headers, ['考核方式', '考试方式']);
  const idxType = findCol(headers, ['课程性质']);
  const idxAttr = findCol(headers, ['课程属性']);
  const idxIsExam = findCol(headers, ['是否考试']);

  rows.slice(1).each((i, tr) => {
    const cells = $(tr)
      .find('td')
      .map((_, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();
    if (cells.length < 4) return;

    const courseName = idxName !== -1 ? cells[idxName] || '' : '';
    if (!courseName) return;

    const indexVal =
      idxIndex !== -1 ? parseInt(cells[idxIndex] || '', 10) : i + 1;
    const creditsVal =
      idxCredits !== -1 ? parseFloat(cells[idxCredits] || '0') : 0;
    const hoursVal =
      idxHours !== -1 ? parseFloat(cells[idxHours] || '0') : 0;

    results.push({
      index: Number.isFinite(indexVal) ? indexVal : i + 1,
      term: idxTerm !== -1 ? cells[idxTerm] || '' : '',
      courseCode: idxCode !== -1 ? cells[idxCode] || '' : '',
      courseName,
      department: idxDept !== -1 ? cells[idxDept] || '' : '',
      credits: Number.isFinite(creditsVal) ? creditsVal : 0,
      totalHours: Number.isFinite(hoursVal) ? hoursVal : 0,
      assessment: idxAssess !== -1 ? cells[idxAssess] || '' : '',
      courseType: idxType !== -1 ? cells[idxType] || '' : '',
      courseAttr: idxAttr !== -1 ? cells[idxAttr] || '' : '',
      isExam: idxIsExam !== -1 ? cells[idxIsExam] || '' : '',
    });
  });

  return results;
}
