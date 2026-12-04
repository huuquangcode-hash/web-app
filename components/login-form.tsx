"use client"

import { cn } from "cn"
import { FirebaseError } from "firebase/app"
import {
  signInWithEmailAndPassword,
  type User,
  type UserCredential,
} from "firebase/auth"
import { CircleAlertIcon } from "lucide-react"
import Link from "next/link"
import { useEffect, useState, type FormEvent } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { createDashboardSession } from "@/lib/dashboard-session-client"
import { getFirebaseAuth, signInWithGoogle } from "@/lib/firebase"

async function openDashboard(user: User, isActive = () => true) {
  const token = await user.getIdToken()
  if (!isActive()) return

  await createDashboardSession(token)
  if (isActive()) window.location.replace("/dashboard")
}

function getSignInError(error: unknown) {
  if (error instanceof Error && error.message.startsWith("Tài khoản đã bị khóa")) return error.message
  switch (error instanceof FirebaseError ? error.code : undefined) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/user-disabled":
      return "The email or password is incorrect."
    case "auth/popup-closed-by-user":
      return "The Google sign-in window was closed. Please try again."
    case "auth/popup-blocked":
      return "Allow pop-ups for this site and try again."
    case "auth/unauthorized-domain":
      return "This site is not authorized for Google sign-in."
    case "auth/operation-not-allowed":
      return "This sign-in method is not enabled for this app."
    case "auth/configuration-not-found":
      return "Firebase Authentication is not configured for this app."
    case "auth/account-exists-with-different-credential":
      return "Use the sign-in method already associated with this email."
    case "auth/network-request-failed":
      return "Check your internet connection and try again."
    case "auth/too-many-requests":
      return "Too many attempts. Please try again later."
    default:
      return "Unable to sign in. Please try again."
  }
}

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const [pending, setPending] = useState<"restore" | "email" | "google" | null>("restore")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function restoreSession() {
      const auth = getFirebaseAuth()
      await auth.authStateReady()
      if (!active) return

      if (auth.currentUser) {
        await openDashboard(auth.currentUser, () => active)
      } else {
        setPending(null)
      }
    }

    void restoreSession().catch((error) => {
      if (!active) return
      setPending(null)
      setError(getSignInError(error))
    })

    return () => { active = false }
  }, [])

  async function signIn(method: "email" | "google", request: () => Promise<UserCredential>) {
    if (pending) return

    setError(null)
    setPending(method)
    try {
      const { user } = await request()
      await openDashboard(user)
    } catch (error) {
      setError(getSignInError(error))
      setPending(null)
    }
  }

  function handleEmailSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get("email") ?? "").trim()
    const password = String(formData.get("password") ?? "")

    void signIn("email", () => signInWithEmailAndPassword(getFirebaseAuth(), email, password))
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">
            <h1>Welcome back</h1>
          </CardTitle>
          <CardDescription>
            Login with your email or Google account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="post" onSubmit={handleEmailSignIn} aria-busy={pending !== null}>
            <FieldGroup>
              <Field>
                <Button
                  variant="outline"
                  type="button"
                  disabled={pending !== null}
                  onClick={() => void signIn("google", signInWithGoogle)}
                >
                  <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                    <path
                      d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
                      fill="currentColor"
                    />
                  </svg>
                  {pending === "google" ? "Opening Google…" : "Login with Google"}
                </Button>
              </Field>
              <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">
                Or continue with
              </FieldSeparator>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="m@example.com"
                  required
                />
              </Field>
              <Field>
                <div className="flex items-center">
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Link
                    href="/login/dat-mat-khau"
                    className="ml-auto text-sm underline-offset-4 hover:underline"
                  >
                    Forgot your password?
                  </Link>
                </div>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Field>
              <Field>
                <Button type="submit" disabled={pending !== null}>
                  {pending === "email" ? "Signing in…" : "Login"}
                </Button>
                {error && (
                  <Alert variant="destructive">
                    <CircleAlertIcon aria-hidden="true" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <FieldDescription className="text-center">
                  Don&apos;t have an account? <a href="#">Sign up</a>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
      <FieldDescription className="px-6 text-center">
        By clicking continue, you agree to our <a href="#">Terms of Service</a>{" "}
        and <a href="#">Privacy Policy</a>.
      </FieldDescription>
    </div>
  )
}
