import * as cheerio from 'cheerio';
import type { TimetableEntry } from '@/lib/types';
import { dedupeTimetableEntries } from '@/lib/week';

/**
 * Expands week expressions like "1-16(周)", "1-8,10-16(单周)", "2-14(双周)", "17(周)[01-02-03节]".
 */
export function expandWeeks(raw: string): number[] {
  const weeks = new Set<number>();
  const isOdd = raw.includes('单');
  const isEven = raw.includes('双');
  const cleaned = raw
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)|（[^）]*）|周/g, '')
    .trim();

  for (const part of cleaned.split(/[,，、\s]+/)) {
    if (!part) continue;
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      const start = parseInt(range[1], 10);
      const end = parseInt(range[2], 10);
      for (let w = start; w <= end && w <= 30; w++) {
        if (isOdd && w % 2 === 0) continue;
        if (isEven && w % 2 === 1) continue;
        weeks.add(w);
      }
    } else if (/^\d+$/.test(part)) {
      const w = parseInt(part, 10);
      if (w >= 1 && w <= 30) weeks.add(w);
    }
  }

  return Array.from(weeks).sort((a, b) => a - b);
}

function parsePeriodRange(label: string, fallbackRowIdx: number): [number, number] {
  // Remove clock times like 08:20 / 08:50 so they aren't mistaken for section numbers
  const withoutTimes = label.replace(/\d{1,2}:\d{2}(?:\s*[~-]\s*\d{1,2}:\d{2})?/g, '');
  const nums = withoutTimes
    .match(/\d+/g)
    ?.map((n) => parseInt(n, 10))
    .filter((n) => n >= 1 && n <= 14);
  if (nums && nums.length >= 2) {
    return [nums[0], nums[nums.length - 1]];
  }
  const start = fallbackRowIdx * 2 + 1;
  return [start, start + 1];
}

export function parseTimetable(html: string): TimetableEntry[] {
  const $ = cheerio.load(html);
  const entries: TimetableEntry[] = [];

  const table = $('#kbtable').length > 0 ? $('#kbtable') : $('table.Nsb_r_list');
  if (table.length === 0) return entries;

  const rows = table.find('tr');
  let bodyRowIdx = 0;

  rows.each((_, tr) => {
    const thText = $(tr).find('th').first().text().replace(/\s+/g, ' ').trim();
    const tds = $(tr).find('td');
    if (tds.length < 5) return;

    const [defaultStart, defaultEnd] = parsePeriodRange(thText, bodyRowIdx);
    bodyRowIdx += 1;

    tds.each((dayIdx, td) => {
      const dayOfWeek = dayIdx + 1;
      if (dayOfWeek < 1 || dayOfWeek > 7) return;

      const contentEl = $(td).find('.kbcontent').first();
      const targetEl = contentEl.length > 0 ? contentEl : $(td);

      const htmlFragment = targetEl.html() || '';
      if (!htmlFragment.trim() || htmlFragment.replace(/&nbsp;|\s+/g, '') === '') {
        return;
      }

      const rawText = htmlFragment
        .replace(/<font[^>]*title=["']老师["'][^>]*>([\s\S]*?)<\/font>/gi, '\nTEACHER:$1\n')
        .replace(/<font[^>]*title=["']周次\(节次\)["'][^>]*>([\s\S]*?)<\/font>/gi, '\nWEEKS:$1\n')
        .replace(/<font[^>]*title=["']教室["'][^>]*>([\s\S]*?)<\/font>/gi, '\nROOM:$1\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ');

      const blocks = rawText.split(/-{5,}/);
      for (const block of blocks) {
        const lines = block
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length === 0) continue;

        let courseName = '';
        let teacher = '';
        let weeksText = '';
        let room = '';
        let periodStart = defaultStart;
        let periodEnd = defaultEnd;

        for (const line of lines) {
          if (line.startsWith('TEACHER:')) {
            teacher = line.slice('TEACHER:'.length).trim();
          } else if (line.startsWith('WEEKS:')) {
            weeksText = line.slice('WEEKS:'.length).trim();
          } else if (line.startsWith('ROOM:')) {
            room = line.slice('ROOM:'.length).trim();
          } else if (!courseName) {
            courseName = line;
          } else if (!teacher && !line.includes('(') && line.length <= 16) {
            teacher = line;
          } else if (!weeksText && line.includes('周')) {
            weeksText = line;
          } else if (!room) {
            room = line;
          }
        }

        if (!courseName || courseName.includes('备注')) continue;

        // Handle [01-02节] or [01-02-03节]
        const secMatch = weeksText.match(/\[([^\]]*?)节\]/);
        if (secMatch) {
          const secNums = secMatch[1].match(/\d+/g)?.map((n) => parseInt(n, 10)) || [];
          if (secNums.length >= 1) {
            periodStart = secNums[0];
            periodEnd = secNums[secNums.length - 1];
          }
        }
        const cleanedWeeksText = weeksText.replace(/\[[^\]]*\]/g, '').trim();

        entries.push({
          courseName,
          teacher,
          room,
          dayOfWeek,
          periodStart,
          periodEnd,
          weeksText: cleanedWeeksText || weeksText,
          weeks: expandWeeks(cleanedWeeksText || weeksText),
        });
      }
    });
  });

  return dedupeTimetableEntries(entries);
}
