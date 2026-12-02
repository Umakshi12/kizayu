import { prisma } from "../db";
import { deleteStoredFile } from "./files";

/**
 * Removes an account and everything it created: posts, photos, messages, health data, location, study data and more.
 * Circles the person owns pass to the next member, or are deleted if they were the only one in them.
 * Used by the in-app "Delete account" button and by the public deletion page the Play Store asks for.
 */
export async function deleteAccount(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const [posts, stories, messages, sosClips, albumPhotos, studyFiles] = await Promise.all([
    prisma.post.findMany({ where: { authorId: u.id }, select: { imageUrl: true } }),
    prisma.story.findMany({ where: { authorId: u.id }, select: { imageUrl: true } }),
    prisma.message.findMany({ where: { userId: u.id }, select: { imageUrl: true, audioUrl: true } }),
    prisma.sosClip.findMany({ where: { event: { userId: u.id } }, select: { url: true } }),
    prisma.albumPhoto.findMany({ where: { uploadedById: u.id }, select: { url: true } }),
    prisma.studyNote.findMany({ where: { userId: u.id, kind: "file" }, select: { url: true } }),
  ]);
  const files = [...posts.map(x => x.imageUrl), ...stories.map(x => x.imageUrl), ...messages.map(x => x.imageUrl), ...messages.map(x => x.audioUrl), ...sosClips.map(x => x.url), ...albumPhotos.map(x => x.url), ...studyFiles.map(x => x.url)]
    .concat(u.avatarUrl?.includes("/uploads/") ? [u.avatarUrl] : []);

  await prisma.$transaction(async tx => {
    const owned = await tx.circleMember.findMany({ where: { userId: u.id, role: "owner" } });
    for (const m of owned) {
      const next = await tx.circleMember.findFirst({ where: { circleId: m.circleId, userId: { not: u.id } }, orderBy: { id: "asc" } });
      if (next) await tx.circleMember.update({ where: { id: next.id }, data: { role: "owner" } });
      else await tx.circle.delete({ where: { id: m.circleId } });
    }
    await tx.albumPhoto.deleteMany({ where: { uploadedById: u.id } });
    const targets = [u.email, u.phone].filter((t): t is string => !!t);
    if (targets.length) await tx.verificationCode.deleteMany({ where: { target: { in: targets } } });
    await tx.user.delete({ where: { id: u.id } }); // cascades to all personal data
  });
  for (const f of files) await deleteStoredFile(f);
}
