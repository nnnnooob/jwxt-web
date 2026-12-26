import * as cheerio from 'cheerio';
import type {
  CurriculumCategory,
  CurriculumCourse,
  CurriculumData,
  CurriculumStatus,
} from '@/lib/types';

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

function detectStatus(rawStatus: string, rawScore: string): CurriculumStatus {
  const s = `${rawStatus} ${rawScore}`.replace(/\s+/g, '');
  if (
    s.includes('已修') ||
    s.includes('通过') ||
    s.includes('合格') ||
    s.includes('良好') ||
    s.includes('优秀') ||
    s.includes('中等') ||
    s.includes('完成')
  ) {
    return 'passed';
  }
  const scoreNum = parseFloat(rawScore);
  if (Number.isFinite(scoreNum)) {
    return scoreNum >= 60 ? 'passed' : 'in_progress';
  }
  if (
    s.includes('修读中') ||
    s.includes('在读') ||
    s.includes('已选') ||
    s.includes('进行中')
  ) {
    return 'in_progress';
  }
  return 'unstarted';
}

export function emptyCurriculum(): CurriculumData {
  return {
    totalRequiredCredits: 0,
    totalEarnedCredits: 0,
    totalInProgressCredits: 0,
    categories: [],
    courses: [],
  };
}

export function parseCurriculum(html: string): CurriculumData {
  const $ = cheerio.load(html);
  const data = emptyCurriculum();

  // Extract optional 培养目标 & 毕业要求 blocks
  const textBlocks: string[] = [];
  $('table td, .panel-body, div').each((_, el) => {
    const ownText = $(el).clone().children('table').remove().end().text().trim();
    if (ownText.includes('一、培养目标') && !data.objectives && ownText.length > 40 && ownText.length < 3000) {
      data.objectives = ownText.replace(/\n{3,}/g, '\n\n').trim();
    } else if (
      ownText.includes('二、详细说明') &&
      !data.graduationNotes &&
      ownText.length > 40 &&
      ownText.length < 4000
    ) {
      data.graduationNotes = ownText.replace(/\n{3,}/g, '\n\n').trim();
    }
    if (ownText.length > 20 && ownText.length < 2500) {
      textBlocks.push(ownText);
    }
  });

  // Find all tables that look like curriculum/completion course tables
  const courses: CurriculumCourse[] = [];
  let rowSeq = 0;

  $('table').each((_, tbl) => {
    const rows = $(tbl).find('tr');
    if (rows.length < 2) return;

    // Look for a header row in the first 3 rows
    let headerIdx = -1;
    let headers: string[] = [];
    for (let i = 0; i < Math.min(3, rows.length); i++) {
      const h = $(rows[i])
        .find('th, td')
        .map((__, el) => $(el).text().replace(/\s+/g, '').trim())
        .get();
      if (
        h.some((x) => x.includes('课程名称')) &&
        (h.some((x) => x.includes('学分')) || h.some((x) => x.includes('编号')))
      ) {
        headerIdx = i;
        headers = h;
        break;
      }
    }

    if (headerIdx === -1) return;

    const idxCat = findCol(headers, ['课程体系', '课程类别', '课程模块', '课程性质', '模块']);
    const idxCode = findCol(headers, ['课程编号', '课程代码']);
    const idxName = findCol(headers, ['课程名称']);
    const idxCredits = findCol(headers, ['学分']);
    const idxHours = findCol(headers, ['总学时', '学时']);
    const idxTerm = findCol(headers, ['开设学期', '开课学期', '建议学期', '学期']);
    const idxAttr = findCol(headers, ['课程属性', '修读要求', '属性']);
    const idxAssess = findCol(headers, ['考核方式', '考试方式']);
    const idxStatus = findCol(headers, ['完成情况', '修读状态', '状态', '是否通过']);
    const idxScore = findCol(headers, ['成绩', '最好成绩', '得分']);

    let currentCategory = '默认模块';
    let catRowspanLeft = 0;

    rows.slice(headerIdx + 1).each((__, tr) => {
      const tdEls = $(tr).find('td');
      if (tdEls.length < 3) return;

      const rawCells: string[] = [];
      let colOffset = 0;

      // If previous row had a rowspan in the category column, shift indices by 1
      if (catRowspanLeft > 0) {
        rawCells.push(currentCategory);
        catRowspanLeft -= 1;
        colOffset = 1;
      }

      tdEls.each((cIdx, td) => {
        const text = $(td).text().replace(/\s+/g, ' ').trim();
        const rs = parseInt($(td).attr('rowspan') || '1', 10);
        if (cIdx === 0 && colOffset === 0 && idxCat === 0 && rs > 1) {
          currentCategory = text || currentCategory;
          catRowspanLeft = rs - 1;
        }
        rawCells.push(text);
      });

      const joined = rawCells.join('');
      if (
        joined.includes('小计') ||
        joined.includes('合计') ||
        joined.includes('未查询到数据')
      ) {
        return;
      }

      const courseName = idxName !== -1 ? rawCells[idxName] || '' : '';
      if (!courseName || courseName === '课程名称') return;

      const rowCat =
        idxCat !== -1 && rawCells[idxCat]
          ? rawCells[idxCat]
          : currentCategory || '综合模块';
      if (rowCat && rowCat.length <= 24) {
        currentCategory = rowCat;
      }

      const creditsVal =
        idxCredits !== -1 ? parseFloat(rawCells[idxCredits] || '0') : 0;
      const hoursVal =
        idxHours !== -1 ? parseFloat(rawCells[idxHours] || '0') : 0;
      const rawStatus = idxStatus !== -1 ? rawCells[idxStatus] || '' : '';
      const rawScore = idxScore !== -1 ? rawCells[idxScore] || '' : '';
      const status = detectStatus(rawStatus, rawScore);

      rowSeq += 1;
      courses.push({
        id: `${rowSeq}-${rawCells[idxCode] || courseName}`,
        category: currentCategory || '综合模块',
        courseCode: idxCode !== -1 ? rawCells[idxCode] || '' : '',
        courseName,
        credits: Number.isFinite(creditsVal) ? creditsVal : 0,
        totalHours: Number.isFinite(hoursVal) ? hoursVal : 0,
        term: idxTerm !== -1 ? rawCells[idxTerm] || '' : '',
        courseAttr: idxAttr !== -1 ? rawCells[idxAttr] || '' : '',
        assessment: idxAssess !== -1 ? rawCells[idxAssess] || '' : '',
        status,
        score: rawScore || undefined,
      });
    });
  });

  // Deduplicate if nested tables matched twice
  const seen = new Set<string>();
  const deduped: CurriculumCourse[] = [];
  for (const c of courses) {
    const key = `${c.category}|${c.courseCode}|${c.courseName}|${c.term}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(c);
  }

  // Build category aggregations (prefer explicit "(应修 X / 已修 Y)" from portal header when present)
  const catMap = new Map<string, CurriculumCategory & { explicitReq?: number; explicitEarned?: number }>();
  for (const c of deduped) {
    const rawName = c.category || '综合模块';
    const explicitMatch = rawName.match(
      /^(.*?)\s*[（(]\s*应修\s*([\d.]+)\s*\/\s*已修\s*([\d.]+)\s*[)）]/
    );
    const name = explicitMatch ? explicitMatch[1].trim() : rawName;
    let cat = catMap.get(name);
    if (!cat) {
      cat = {
        name,
        requiredCredits: 0,
        earnedCredits: 0,
        inProgressCredits: 0,
        totalCount: 0,
        completedCount: 0,
        inProgressCount: 0,
        explicitReq: explicitMatch ? parseFloat(explicitMatch[2]) : undefined,
        explicitEarned: explicitMatch ? parseFloat(explicitMatch[3]) : undefined,
      };
      catMap.set(name, cat);
    }
    c.category = name;
    cat.requiredCredits += c.credits;
    cat.totalCount += 1;
    if (c.status === 'passed') {
      cat.earnedCredits += c.credits;
      cat.completedCount += 1;
    } else if (c.status === 'in_progress') {
      cat.inProgressCredits += c.credits;
      cat.inProgressCount += 1;
    }
  }

  const categories = Array.from(catMap.values()).map((c) => ({
    name: c.name,
    requiredCredits:
      c.explicitReq !== undefined && Number.isFinite(c.explicitReq)
        ? Math.round(c.explicitReq * 10) / 10
        : Math.round(c.requiredCredits * 10) / 10,
    earnedCredits:
      c.explicitEarned !== undefined && Number.isFinite(c.explicitEarned)
        ? Math.round(c.explicitEarned * 10) / 10
        : Math.round(c.earnedCredits * 10) / 10,
    inProgressCredits: Math.round(c.inProgressCredits * 10) / 10,
    totalCount: c.totalCount,
    completedCount: c.completedCount,
    inProgressCount: c.inProgressCount,
  }));

  data.courses = deduped;
  data.categories = categories;
  data.totalRequiredCredits =
    Math.round(categories.reduce((a, c) => a + c.requiredCredits, 0) * 10) / 10;
  data.totalEarnedCredits =
    Math.round(categories.reduce((a, c) => a + c.earnedCredits, 0) * 10) / 10;
  data.totalInProgressCredits =
    Math.round(categories.reduce((a, c) => a + c.inProgressCredits, 0) * 10) / 10;

  return data;
}
