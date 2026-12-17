"use client"

import { CopyIcon } from "lucide-react"
import type { ReactNode } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

import type { DriveSetup } from "../data/extension-schema"

const scope = "https://www.googleapis.com/auth/drive.metadata.readonly"

async function copy(value: string, message: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.success(message)
  } catch {
    toast.error("Trình duyệt không cho phép sao chép.")
  }
}

/** 32 random bytes made in the browser; the key goes straight to the clipboard and is never sent or stored. */
function copyTokenKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  void copy(btoa(String.fromCharCode(...bytes)), "Đã sao chép khóa mới. Hãy dán vào GOOGLE_DRIVE_TOKEN_KEY.")
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  return <a className="font-medium underline" href={href} target="_blank" rel="noopener noreferrer">{children}</a>
}

function CopyValue({ value }: { value: string }) {
  return (
    <span className="mt-1 flex flex-wrap items-center gap-2">
      <code className="rounded-md bg-muted px-2 py-1 text-xs wrap-anywhere">{value}</code>
      <Button size="sm" variant="outline" onClick={() => void copy(value, "Đã sao chép.")}><CopyIcon />Sao chép</Button>
    </span>
  )
}

export function DriveSetupGuide({ setup }: { setup: DriveSetup }) {
  return (
    <section aria-labelledby="drive-setup" className="space-y-3 rounded-xl border bg-card p-4 text-sm shadow-(--card-shadow)">
      <div>
        <h2 id="drive-setup" className="text-base font-semibold">Cần cấu hình trước khi kết nối Google Drive</h2>
        <p className="text-muted-foreground">Chỉ làm một lần. Hướng dẫn này chỉ hiện với quản trị viên.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span>Biến còn thiếu hoặc chưa đúng trên máy chủ:</span>
        {setup.missing.map((name) => <Badge key={name} variant="destructive">{name}</Badge>)}
      </div>
      <ol className="list-decimal space-y-3 pl-5">
        <li>Mở <Link href="https://console.cloud.google.com/apis/library/drive.googleapis.com">Google Drive API</Link>, chọn đúng project và bấm <strong>Enable</strong>.</li>
        <li>Mở <Link href="https://console.cloud.google.com/auth/overview">Google Auth Platform</Link>, thiết lập màn hình đồng ý. Nếu ứng dụng ở chế độ <strong>Testing</strong>, thêm từng Gmail cần kết nối vào <strong>Audience → Test users</strong>. Trong <strong>Data Access</strong>, thêm quyền:
          <CopyValue value={scope} />
        </li>
        <li>Mở <Link href="https://console.cloud.google.com/auth/clients">Clients</Link>, bấm <strong>Create client</strong>, chọn loại <strong>Web application</strong>. Dán địa chỉ sau vào <strong>Authorized redirect URIs</strong>:
          <CopyValue value={setup.redirectUri} />
        </li>
        <li>Trên Vercel, mở <strong>Settings → Environment Variables</strong> và thêm cho môi trường <strong>Production</strong>:
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li><code>GOOGLE_DRIVE_CLIENT_ID</code>: Client ID vừa tạo.</li>
            <li><code>GOOGLE_DRIVE_CLIENT_SECRET</code>: Client secret vừa tạo.</li>
            <li><code>GOOGLE_DRIVE_REDIRECT_URI</code>: địa chỉ ở bước 3.</li>
            <li><code>GOOGLE_DRIVE_TOKEN_KEY</code>: khóa mã hóa kết nối. Không đổi khóa này về sau, nếu đổi phải kết nối lại các tài khoản.
              <Button size="sm" variant="outline" className="mt-1 flex" onClick={copyTokenKey}><CopyIcon />Tạo và sao chép khóa</Button>
            </li>
          </ul>
        </li>
        <li>Triển khai lại ứng dụng (<strong>Deployments → Redeploy</strong>), rồi quay lại trang này và bấm <strong>Kết nối tài khoản Google</strong>.</li>
      </ol>
    </section>
  )
}
