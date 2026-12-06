import { toLunar } from "@nhatnguyet/am-lich"

const fixedSolarHolidays: Partial<Record<string, string>> = {
  "01-01": "Tết Dương lịch",
  "04-30": "Ngày 30/04",
  "05-01": "Ngày Quốc tế Lao động",
  "09-02": "Quốc khánh",
  "11-24": "Ngày 24/11",
}

type YearHolidays = {
  tet: readonly string[]
  nationalDayAdjacent: readonly string[]
}

// Thêm mục cho từng năm và điền ngày dương lịch dạng "YYYY-MM-DD" vào mảng tương ứng.
// tet: mỗi ngày nghỉ Tết là một phần tử. nationalDayAdjacent: chỉ điền ngày nghỉ cạnh 02/09.
// Bỏ trống mảng nếu chưa có lịch nghỉ. Ngày 02/09 chính đã có trong danh sách cố định.
export const calendarHolidaysByYear: Partial<Record<number, YearHolidays>> = {
  2026: { tet: [], nationalDayAdjacent: [] },
  2027: { tet: [], nationalDayAdjacent: [] },
}

export function calendarDayInfo(date: string) {
  const year = Number(date.slice(0, 4))
  const monthDay = date.slice(5)
  const lunar = year >= 1900 && year <= 2100 ? toLunar(date, { country: "VN" }) : undefined
  const extra = calendarHolidaysByYear[year]
  const lunarHoliday = lunar?.day === 10 && lunar.month === 3 && !lunar.leap ? "Giỗ Tổ Hùng Vương"
    : extra?.tet.includes(date) ? "Nghỉ Tết Âm lịch" : undefined
  const holiday = fixedSolarHolidays[monthDay] ||
    (year >= 2027 && monthDay === "07-27" ? "Ngày 27/07" : undefined) ||
    lunarHoliday ||
    (extra?.nationalDayAdjacent.includes(date) ? "Nghỉ liền kề Quốc khánh" : undefined)

  return { lunar, holiday, highlightLunar: Boolean(lunarHoliday || lunar?.day === 1 || lunar?.day === 15) }
}
