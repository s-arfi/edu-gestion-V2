import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/lib/auth";

export const getStudentForUser = cache(
  async (schoolId: string, user: SessionUser) => {
    // 1. Cherche l'élève lié à cet utilisateur
    let student = await prisma.student.findFirst({
      where: { schoolId, userId: user.id },
      include: {
        enrollments: {
          where: { schoolId },
          include: { class: true, academicYear: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    // 2. Si c'est un administrateur en train de tester ou prévisualiser l'espace élève
    const canPreview = !student && (user.globalRole === "SUPER_ADMIN" ||
      Boolean(await prisma.membership.findFirst({
        where: { schoolId, userId: user.id, role: "SCHOOL_ADMIN" },
        select: { id: true },
      })));
    if (canPreview) {
      student = await prisma.student.findFirst({
        where: { schoolId },
        include: {
          enrollments: {
            where: { schoolId },
            include: { class: true, academicYear: true },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
        orderBy: { matricule: "asc" },
      });
    }

    return student;
  }
);
