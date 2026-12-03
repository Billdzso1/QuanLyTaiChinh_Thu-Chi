import { prisma } from "@/lib/prisma";

/**
 * Normalize a room number for duplicate comparison within the same property
 * (e.g. "P.01", "P01", "p-01", "P 01" -> "p01").
 */
export function normalizeRoomKey(roomNumber?: string | null): string {
  return String(roomNumber || "")
    .trim()
    .toLowerCase()
    .replace(/[\s._-]+/g, "");
}

/**
 * Find an existing room in the same property whose normalized roomNumber matches.
 */
export async function findDuplicateRoom(propertyId: string, roomNumber: string) {
  const targetKey = normalizeRoomKey(roomNumber);
  if (!targetKey) return null;

  const existingRooms = await prisma.room.findMany({
    where: { propertyId },
    select: { id: true, roomNumber: true },
  });

  return existingRooms.find((r) => normalizeRoomKey(r.roomNumber) === targetKey) ?? null;
}
