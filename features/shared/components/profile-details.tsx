export type DashboardProfile = {
  name: string | null
  email: string | null
}

export function ProfileDetails({ profile }: { profile: DashboardProfile }) {
  return (
    <dl className="grid gap-5 sm:grid-cols-2">
      <div>
        <dt className="text-muted-foreground">Tên hiển thị</dt>
        <dd className="mt-1 font-medium">{profile.name ?? "Chưa cập nhật"}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Email</dt>
        <dd className="mt-1 font-medium break-words">{profile.email ?? "Chưa cập nhật"}</dd>
      </div>
    </dl>
  )
}
