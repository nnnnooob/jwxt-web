import * as cheerio from 'cheerio';
import type { GradeItem } from '@/lib/types';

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

const TEXT_SCORE_MAP: Record<string, number> = {
  优秀: 95,
  优: 95,
  良好: 85,
  良: 85,
  中等: 75,
  中: 75,
  及格: 65,
  合格: 75,
  通过: 75,
  不及格: 40,
  不合格: 40,
  不通过: 40,
};

function parseScoreNumeric(score: string): number | null {
  const s = score.replace(/\s+/g, '');
  if (!s) return null;
  const num = parseFloat(s);
  if (Number.isFinite(num)) return num;
  if (TEXT_SCORE_MAP[s] !== undefined) return TEXT_SCORE_MAP[s];
  return null;
}

export function isPassingScore(score: string, numeric: number | null): boolean {
  const s = score.replace(/\s+/g, '');
  if (s.includes('不及') || s.includes('不合') || s.includes('不通') || s.includes('缺考')) {
    return false;
  }
  if (numeric !== null) return numeric >= 60;
  return Boolean(s);
}

export function parseGrades(html: string): GradeItem[] {
  const $ = cheerio.load(html);
  const results: GradeItem[] = [];

  if (html.includes('未查询到数据')) return results;

  let targetTable = $('#dataList');
  if (targetTable.length === 0) {
    $('table').each((_, tbl) => {
      const text = $(tbl).text();
      if (text.includes('课程名称') && text.includes('成绩')) {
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

  const idxTerm = findCol(headers, ['开课学期', '学期']);
  const idxCode = findCol(headers, ['课程编号', '课程代码']);
  const idxName = findCol(headers, ['课程名称']);
  const idxScore = findCol(headers, ['成绩', '总成绩']);
  const idxCredits = findCol(headers, ['学分']);
  const idxGpa = findCol(headers, ['绩点', '学分绩点']);
  const idxAttr = findCol(headers, ['课程属性']);
  const idxType = findCol(headers, ['课程性质']);
  const idxExamType = findCol(headers, ['考核方式', '考试性质']);

  rows.slice(1).each((_, tr) => {
    const cells = $(tr)
      .find('td')
      .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();
    if (cells.length < 4) return;
    if (cells.join('').includes('未查询到数据')) return;

    const courseName = idxName !== -1 ? cells[idxName] || '' : '';
    if (!courseName) return;

    const score = idxScore !== -1 ? cells[idxScore] || '' : '';
    const numericScore = parseScoreNumeric(score);
    const creditsParsed = idxCredits !== -1 ? parseFloat(cells[idxCredits] || '0') : 0;
    let gpaParsed = idxGpa !== -1 ? parseFloat(cells[idxGpa] || '') : NaN;

    // Fallback standard 5.0 GPA formula if portal didn't output GPA column
    if (!Number.isFinite(gpaParsed) && numericScore !== null) {
      gpaParsed = numericScore >= 60 ? Math.max(0, (numericScore - 50) / 10) : 0;
    }

    results.push({
      term: idxTerm !== -1 ? cells[idxTerm] || '' : '',
      courseCode: idxCode !== -1 ? cells[idxCode] || '' : '',
      courseName,
      score,
      numericScore,
      credits: Number.isFinite(creditsParsed) ? creditsParsed : 0,
      gpa: Number.isFinite(gpaParsed) ? Math.round(gpaParsed * 100) / 100 : null,
      courseAttr: idxAttr !== -1 ? cells[idxAttr] || '' : '',
      courseType: idxType !== -1 ? cells[idxType] || '' : '',
      examType: idxExamType !== -1 ? cells[idxExamType] || '' : '',
    });
  });

  return results;
}

export interface GpaStats {
  weightedGpa: number | null;
  averageScore: number | null;
  earnedCredits: number;
  passedCount: number;
  byTerm: { term: string; gpa: number; credits: number; count: number }[];
}

export function computeGpaStats(grades: GradeItem[]): GpaStats {
  if (!grades || grades.length === 0) {
    return {
      weightedGpa: null,
      averageScore: null,
      earnedCredits: 0,
      passedCount: 0,
      byTerm: [],
    };
  }

  let gpaCredits = 0;
  let weightedGpaSum = 0;
  let scoreCredits = 0;
  let weightedScoreSum = 0;
  let earnedCredits = 0;
  let passedCount = 0;

  const termMap = new Map<
    string,
    { gpaCredits: number; gpaSum: number; credits: number; count: number }
  >();

  for (const g of grades) {
    const passed = isPassingScore(g.score, g.numericScore);
    if (passed) {
      earnedCredits += g.credits;
      passedCount += 1;
    }
    if (g.gpa !== null && g.credits > 0) {
      gpaCredits += g.credits;
      weightedGpaSum += g.gpa * g.credits;
      const t = termMap.get(g.term || '其他') || {
        gpaCredits: 0,
        gpaSum: 0,
        credits: 0,
        count: 0,
      };
      t.gpaCredits += g.credits;
      t.gpaSum += g.gpa * g.credits;
      t.credits += passed ? g.credits : 0;
      t.count += 1;
      termMap.set(g.term || '其他', t);
    }
    if (g.numericScore !== null && g.credits > 0) {
      scoreCredits += g.credits;
      weightedScoreSum += g.numericScore * g.credits;
    }
  }

  const byTerm = Array.from(termMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([term, v]) => ({
      term,
      gpa: v.gpaCredits > 0 ? Math.round((v.gpaSum / v.gpaCredits) * 100) / 100 : 0,
      credits: Math.round(v.credits * 10) / 10,
      count: v.count,
    }));

  return {
    weightedGpa:
      gpaCredits > 0 ? Math.round((weightedGpaSum / gpaCredits) * 100) / 100 : null,
    averageScore:
      scoreCredits > 0
        ? Math.round((weightedScoreSum / scoreCredits) * 10) / 10
        : null,
    earnedCredits: Math.round(earnedCredits * 10) / 10,
    passedCount,
    byTerm,
  };
}
