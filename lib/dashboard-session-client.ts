const sessionPath = "/api/auth/session"

export async function createDashboardSession(idToken: string) {
  const response = await fetch(sessionPath, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}` },
    redirect: "error",
  })

  if (response.status === 403) throw new Error("Tài khoản đã bị khóa hoặc vô hiệu hóa. Hãy liên hệ quản trị viên.")
  if (!response.ok) throw new Error("Unable to create the dashboard session.")
}

export async function clearDashboardSession() {
  const response = await fetch(sessionPath, {
    method: "DELETE",
    headers: { "x-session-request": "1" },
    redirect: "error",
  })
  if (!response.ok) throw new Error("Unable to clear the dashboard session.")
}
