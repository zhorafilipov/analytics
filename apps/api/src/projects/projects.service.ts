import { Injectable, NotFoundException } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { prisma } from "../db.ts";
import { Prisma } from "../generated/prisma/client.ts";
import { MemberRole } from "../generated/prisma/enums.ts";
import type { CreateProjectDto } from "./projects.dto.ts";

const projectSummary = {
  id: true,
  organizationId: true,
  name: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.ProjectSelect;

const projectDetails = { ...projectSummary, publicKey: true } as const;

function generatePublicKey() {
  return `pk_${randomBytes(32).toString("base64url")}`;
}

@Injectable()
export class ProjectsService {
  async listOrganizations(userId: string) {
    const memberships = await prisma.member.findMany({
      where: { userId },
      select: {
        role: true,
        organization: { select: { id: true, name: true } },
      },
      orderBy: [{ createdAt: "asc" }, { organizationId: "asc" }],
    });

    return memberships.map(({ organization, role }) => ({
      ...organization,
      role,
    }));
  }

  list(userId: string) {
    return prisma.project.findMany({
      where: { organization: { members: { some: { userId } } } },
      select: projectSummary,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  }

  async getById(userId: string, projectId: string) {
    const project = await prisma.project.findUnique({
      where: { id: projectId, organization: { members: { some: { userId } } } },
      select: projectDetails,
    });

    if (!project) throw new NotFoundException("Project not found");
    return project;
  }

  async create(userId: string, input: CreateProjectDto) {
    try {
      return await prisma.project.create({
        data: {
          name: input.name,
          publicKey: generatePublicKey(),
          organization: {
            connect: {
              id: input.organizationId,
              members: { some: { userId, role: MemberRole.OWNER } },
            },
          },
        },
        select: projectDetails,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2018", "P2025"].includes(error.code)
      ) {
        throw new NotFoundException("Organization not found");
      }
      throw error;
    }
  }

  async rotatePublicKey(userId: string, projectId: string) {
    try {
      return await prisma.project.update({
        where: {
          id: projectId,
          organization: {
            members: { some: { userId, role: MemberRole.OWNER } },
          },
        },
        data: { publicKey: generatePublicKey() },
        select: projectDetails,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      ) {
        throw new NotFoundException("Project not found");
      }
      throw error;
    }
  }
}
