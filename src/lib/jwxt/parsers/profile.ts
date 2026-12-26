import * as cheerio from 'cheerio';
import type { UserProfile } from '@/lib/types';

export function parseProfile(
  mainHtml: string,
  studentId: string,
  xsxxHtml?: string
): UserProfile {
  const profile: UserProfile = {
    studentId,
    name: studentId,
  };

  const $main = cheerio.load(mainHtml);
  // Qiangzhi xsMain.jsp typically shows "姓名(学号)" in .top-name / #Top1_divLoginName / header
  const topCandidates = [
    $main('#Top1_divLoginName').text().trim(),
    $main('.Nsb_top_c').text().trim(),
    $main('.glyphicon-user').parent().text().trim(),
    $main('.middle-box').text().trim(),
  ];

  for (const text of topCandidates) {
    if (!text) continue;
    const match = text.match(/([\u4e00-\u9fa5]{2,10})\s*[（(]\s*\d{6,}\s*[)）]/);
    if (match?.[1]) {
      profile.name = match[1].trim();
      break;
    }
  }

  // Fallback regex over full body text
  if (profile.name === studentId) {
    const bodyText = $main('body').text();
    const m = bodyText.match(/([\u4e00-\u9fa5]{2,6})\s*[（(]\s*${studentId}\s*[)）]/);
    if (m?.[1]) {
      profile.name = m[1];
    } else {
      const m2 = bodyText.match(new RegExp(`([\\u4e00-\\u9fa5]{2,8})\\s*[（(]${studentId}[)）]`));
      if (m2?.[1]) profile.name = m2[1];
    }
  }

  if (xsxxHtml) {
    const $ = cheerio.load(xsxxHtml);
    const kv: Record<string, string> = {};
    $('tr').each((_, tr) => {
      const cells = $(tr)
        .find('td, th')
        .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
        .get();
      for (let i = 0; i < cells.length - 1; i += 2) {
        const key = cells[i].replace(/[:：]/g, '').trim();
        const val = cells[i + 1].trim();
        if (key && val && !kv[key]) {
          kv[key] = val;
        }
      }
    });

    if (kv['姓名'] && kv['姓名'].length <= 12) profile.name = kv['姓名'];
    if (kv['院系'] || kv['学院']) profile.college = kv['院系'] || kv['学院'];
    if (kv['专业']) profile.major = kv['专业'];
    if (kv['班级']) profile.className = kv['班级'];
  }

  return profile;
}
