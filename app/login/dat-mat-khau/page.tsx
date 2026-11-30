"use client"

import { sendPasswordResetEmail } from "firebase/auth"
import Link from "next/link"
import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getFirebaseAuth } from "@/lib/firebase"

export default function SetPasswordPage() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  async function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim()
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), email)
      setMessage("Nếu email đã đăng ký, hãy mở thư Firebase để đặt hoặc đổi mật khẩu.")
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined
      setMessage(code === "auth/user-not-found"
        ? "Nếu email đã đăng ký, hãy mở thư Firebase để đặt hoặc đổi mật khẩu."
        : "Chưa thể gửi yêu cầu. Hãy thử lại sau.")
    } finally {
      setBusy(false)
    }
  }
  return <main className="flex min-h-svh items-center justify-center bg-muted p-4">
    <Card className="w-full max-w-sm">
      <CardHeader><CardTitle><h1 className="text-xl">Đặt mật khẩu</h1></CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <form method="post" className="space-y-4" onSubmit={(event) => void requestLink(event)}>
          <Label htmlFor="reset-email">Email đăng nhập</Label>
          <Input id="reset-email" name="email" type="email" autoComplete="email" required />
          <Button disabled={busy}>Gửi liên kết</Button>
        </form>
        {message && <p role="status" className="text-sm">{message}</p>}
        <Link href="/login" className="text-sm underline">Quay lại đăng nhập</Link>
      </CardContent>
    </Card>
  </main>
}
