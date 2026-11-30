"use client"

import { FirebaseError } from "firebase/app"
import { beforeAuthStateChanged, signOut } from "firebase/auth"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { ChevronsUpDownIcon, SparklesIcon, BadgeCheckIcon, CreditCardIcon, BellIcon, LogOutIcon, UsersRoundIcon } from "lucide-react"
import { clearDashboardSession, createDashboardSession } from "@/lib/dashboard-session-client"
import { dashboardHref } from "@/lib/dashboard-navigation"
import { getFirebaseAuth, signInWithGoogle } from "@/lib/firebase"

export type NavUserProfile = {
  name: string | null
  email: string | null
  avatar: string | null
}

function UserIdentity({ user }: { user: NavUserProfile }) {
  const name = user.name || user.email?.split("@")[0] || "Tài khoản"
  const initials = name.split(/\s+/).slice(0, 2)
    .map((part) => Array.from(part)[0]).join("").toUpperCase()

  return (
    <>
      <Avatar className="h-8 w-8 rounded-lg" aria-hidden="true">
        {user.avatar && <AvatarImage src={user.avatar} alt="" referrerPolicy="no-referrer" />}
        <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
      </Avatar>
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{name}</span>
        {user.email && <span className="truncate text-xs">{user.email}</span>}
      </div>
    </>
  )
}

export function NavUser({ user, showNotifications }: { user: NavUserProfile; showNotifications: boolean }) {
  const { isMobile, setOpenMobile } = useSidebar()
  const [operation, setOperation] = useState<"switch" | "logout" | null>(null)

  function closeMobileSidebar() {
    if (isMobile) setOpenMobile(false)
  }

  async function handleSwitchAccount() {
    if (operation) return

    setOperation("switch")
    try {
      const auth = getFirebaseAuth()
      // Keep the current Firebase user until the server accepts the new session.
      const unsubscribe = beforeAuthStateChanged(auth, async (nextUser) => {
        if (nextUser) await createDashboardSession(await nextUser.getIdToken())
      })

      try {
        await signInWithGoogle(auth)
      } finally {
        unsubscribe()
      }

      window.location.reload()
    } catch (error) {
      setOperation(null)
      const code = error instanceof FirebaseError ? error.code : undefined
      if (code === "auth/popup-closed-by-user") return

      toast.error(code === "auth/popup-blocked"
        ? "Hãy cho phép cửa sổ bật lên để chọn tài khoản Google."
        : "Không thể đổi tài khoản Google. Vui lòng thử lại.")
    }
  }

  async function handleSignOut() {
    if (operation) return

    setOperation("logout")
    try {
      await clearDashboardSession()
      await signOut(getFirebaseAuth())
      window.location.replace("/login")
    } catch {
      setOperation(null)
      toast.error("Không thể đăng xuất. Vui lòng thử lại.")
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <UserIdentity user={user} />
              <ChevronsUpDownIcon className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-fit"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <UserIdentity user={user} />
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem>
                <SparklesIcon
                />
                Nâng cấp lên Pro
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild onSelect={closeMobileSidebar}>
                <Link href="/dashboard/ho-so" prefetch={false}>
                  <BadgeCheckIcon />
                  Tài khoản
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem>
                <CreditCardIcon
                />
                Thanh toán
              </DropdownMenuItem>
              {showNotifications && <DropdownMenuItem asChild onSelect={closeMobileSidebar}>
                <Link href={dashboardHref("tong-quan", "thong-bao-nhac-viec")} prefetch={false}>
                  <BellIcon />
                  Thông báo
                </Link>
              </DropdownMenuItem>}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={handleSwitchAccount} disabled={operation !== null}>
              <UsersRoundIcon />
              {operation === "switch" ? "Đang chọn tài khoản…" : "Đổi tài khoản Google"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={handleSignOut} disabled={operation !== null}>
              <LogOutIcon />
              {operation === "logout" ? "Đang đăng xuất…" : "Đăng xuất"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
