const sessionPath = "/api/auth/session"

export async function createDashboardSession(idToken: string) {
  const response = await fetch(sessionPath, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}` },
    redirect: "error",
  })

  if (!response.ok) throw new Error("Unable to create the dashboard session.")
}

export async function clearDashboardSession() {
  const response = await fetch(sessionPath, { method: "DELETE", redirect: "error" })
  if (!response.ok) throw new Error("Unable to clear the dashboard session.")
}
