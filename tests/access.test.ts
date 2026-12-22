import { describe, expect, it } from "vitest"

import {
  can,
  canOpenAnyArea,
  canOpenArea,
  canSeeFreelanceOwnShare,
  hasSystemItem,
  isSystemAdmin,
  isSystemReadOnly,
  type Access,
  type Role,
} from "@/features/system/data/access"
import { freelanceOwnShareArea } from "@/features/system/data/areas"

function makeRole(overrides: Partial<Role> = {}): Role {
  return {
    id: "role-1",
    name: "Test Role",
    description: "",
    scope: "personal",
    permissions: ["read"],
    delegable: false,
    retired: false,
    ...overrides,
  }
}

function makeAccess(roles: Array<{ role: Role; scope?: Role["scope"]; project?: string; record?: string }>, overrides: Partial<Access> = {}): Access {
  return {
    uid: "user-1",
    superAdmin: false,
    state: "active",
    grants: roles.map(({ role, scope, project, record }) => ({
      roleId: role.id,
      scope: scope ?? role.scope,
      project,
      record,
      by: "super-admin",
      at: "2026-12-01T00:00:00.000Z",
      role,
    })),
    ...overrides,
  }
}

describe("RBAC access predicates", () => {
  it("grants everything to superAdmin and denies inactive accounts", () => {
    const superAdmin = makeAccess([], { superAdmin: true })
    expect(can(superAdmin, "delete.permanent", { scope: "system" })).toBe(true)
    expect(canOpenArea(superAdmin, "quan-tri", "phan-quyen")).toBe(true)
    expect(canOpenAnyArea(superAdmin, ["tien-ich/ghi-chu"])).toBe(true)

    const pending = makeAccess([{ role: makeRole({ scope: "system", permissions: ["read", "create"] }) }], { state: "pending" })
    expect(can(pending, "read", { scope: "personal" })).toBe(false)
    expect(canOpenArea(pending, "personal", "so-do-to-chuc")).toBe(false)
  })

  it("enforces area-based role restrictions across sections and items", () => {
    const notesOnlyRole = makeRole({
      scope: "personal",
      permissions: ["read", "create", "update"],
      areas: ["tien-ich/ghi-chu"],
    })
    const access = makeAccess([{ role: notesOnlyRole }])

    expect(can(access, "read", { scope: "personal" })).toBe(true)
    expect(can(access, "read", { scope: "freelance" })).toBe(false)
    expect(canOpenArea(access, "tien-ich", "ghi-chu")).toBe(true)
    expect(canOpenArea(access, "tien-ich", "google-drive")).toBe(false)
    expect(canOpenArea(access, "personal", "thanh-vien-gia-dinh")).toBe(false)
    expect(canOpenAnyArea(access, ["tien-ich/ghi-chu", "tien-ich/google-drive"])).toBe(true)
    expect(canOpenAnyArea(access, ["personal/so-do-to-chuc", "personal/thanh-vien-gia-dinh"])).toBe(false)
  })

  it("supports legacy scope-only roles without areas and ignores retired roles", () => {
    const legacyRole = makeRole({ scope: "personal", permissions: ["read"] })
    const access = makeAccess([{ role: legacyRole }])
    expect(canOpenArea(access, "personal", "so-do-to-chuc")).toBe(true)
    expect(canOpenArea(access, "tien-ich", "ghi-chu")).toBe(true)
    expect(canOpenArea(access, "freelance", "du-an")).toBe(false)

    const retiredAccess = makeAccess([{ role: makeRole({ scope: "system", permissions: ["read"], retired: true }) }])
    expect(can(retiredAccess, "read", { scope: "personal" })).toBe(false)
    expect(canOpenArea(retiredAccess, "personal", "so-do-to-chuc")).toBe(false)
  })

  it("prefers explicit sharedWorkspace flag in isSystemAdmin and falls back for legacy Admin roles", () => {
    const explicitTrue = makeAccess([{
      role: makeRole({
        name: "Quản trị viên hệ thống",
        scope: "system",
        sharedWorkspace: true,
        permissions: ["read", "accounts.manage"],
      }),
    }])
    expect(isSystemAdmin(explicitTrue)).toBe(true)

    const explicitFalseEvenNamedAdmin = makeAccess([{
      role: makeRole({
        name: "Admin",
        scope: "system",
        sharedWorkspace: false,
        permissions: ["read", "accounts.manage"],
      }),
    }])
    expect(isSystemAdmin(explicitFalseEvenNamedAdmin)).toBe(false)

    const legacyNamedAdmin = makeAccess([{
      role: makeRole({
        name: "  Admin ",
        scope: "system",
        permissions: ["read", "accounts.manage"],
      }),
    }])
    expect(isSystemAdmin(legacyNamedAdmin)).toBe(true)

    const projectScopedAdmin = makeAccess([{
      role: makeRole({
        name: "Admin",
        scope: "system",
        sharedWorkspace: true,
        permissions: ["read", "accounts.manage"],
      }),
      project: "proj-1",
    }])
    expect(isSystemAdmin(projectScopedAdmin)).toBe(false)
  })

  it("distinguishes read-only viewers, freelance own-share access, and system items", () => {
    const viewer = makeAccess([{ role: makeRole({ scope: "personal", permissions: ["read"], areas: ["personal/so-do-to-chuc"] }) }])
    expect(isSystemReadOnly(viewer)).toBe(true)

    const editor = makeAccess([{ role: makeRole({ scope: "personal", permissions: ["read", "update"], areas: ["personal/so-do-to-chuc"] }) }])
    expect(isSystemReadOnly(editor)).toBe(false)

    const withOwnShare = makeAccess([{ role: makeRole({ scope: "freelance", permissions: ["read"], areas: ["freelance/du-an", freelanceOwnShareArea] }) }])
    expect(canSeeFreelanceOwnShare(withOwnShare)).toBe(true)

    const spaceManager = makeAccess([{ role: makeRole({ scope: "company", permissions: ["read", "members.manage"] }) }])
    expect(hasSystemItem(spaceManager, "tai-khoan")).toBe(true)
    expect(hasSystemItem(spaceManager, "phan-quyen")).toBe(false)
  })
})
