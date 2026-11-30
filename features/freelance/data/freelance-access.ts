import { can, type Access } from "@/features/system/data/access"

export const freelanceScope = { scope: "freelance" } as const
export const freelanceProjectTarget = (project: string) => ({ ...freelanceScope, project })

// A project is the access boundary for its finances and related entries.
export function readableFreelanceProjects(access: Access): string[] | null {
  if (can(access, "read", freelanceScope)) return null
  return [...new Set(access.grants.flatMap(({ project }) =>
    project && can(access, "read", freelanceProjectTarget(project)) ? [project] : []
  ))]
}

export function canOpenFreelance(access: Access) {
  const projects = readableFreelanceProjects(access)
  return projects === null || projects.length > 0
}
