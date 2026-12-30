// Liệt kê các model Gemini mà GEMINI_API_KEY gọi được bằng generateContent, để chọn giá trị GEMINI_MODEL.
// Chạy: npm run gemini:models   (đọc khóa từ .env.local; không in khóa ra màn hình)
const key = process.env.GEMINI_API_KEY?.trim()
if (!key) {
  console.error("Chưa có GEMINI_API_KEY trong .env.local. Tạo khóa tại https://aistudio.google.com/apikey rồi thêm vào .env.local.")
  process.exit(1)
}

const models = []
let pageToken = ""
do {
  const url = new URL("https://generativelanguage.googleapis.com/v1beta/models")
  url.searchParams.set("pageSize", "100")
  if (pageToken) url.searchParams.set("pageToken", pageToken)
  const response = await fetch(url, { headers: { "x-goog-api-key": key } })
  if (!response.ok) {
    console.error(`Gemini API trả lỗi ${response.status}. Kiểm tra lại GEMINI_API_KEY.`)
    process.exit(1)
  }
  const data = await response.json()
  models.push(...(data.models ?? []))
  pageToken = data.nextPageToken ?? ""
} while (pageToken)

const usable = models.filter((model) => model.supportedGenerationMethods?.includes("generateContent"))
for (const model of usable) {
  console.log(`${model.name.replace(/^models\//, "").padEnd(40)} ${model.displayName ?? ""}`)
}
console.log(`\n${usable.length} model dùng được. Chọn một model hỗ trợ ảnh (vd. dòng Flash) và đặt GEMINI_MODEL=<tên> trong .env.local.`)
