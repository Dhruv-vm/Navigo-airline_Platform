// Server-side storage for DigiYatra face profiles. Only encrypted descriptors are stored, never images.
import crypto from "crypto"
import { query, queryOne, tx } from "@/lib/db"
import { decryptDescriptor, encryptDescriptor } from "@/lib/secret"

type ProfileRow = {
  biometric_profile_id: string; face_descriptor_enc: string; consent_given: boolean
  consent_timestamp: string; is_active: boolean; last_verified_at: string | null; created_at: string
}

export async function getBiometricProfile(userId: string) {
  const r = await queryOne<ProfileRow>("select * from user_biometric_profiles where user_id = $1 and is_active", [userId])
  if (!r) return null
  return {
    biometricProfileId: r.biometric_profile_id, consentGiven: r.consent_given, consentTimestamp: r.consent_timestamp,
    isActive: true, lastVerifiedAt: r.last_verified_at, createdAt: r.created_at,
  }
}

export async function getProfileDescriptor(userId: string): Promise<number[] | null> {
  const r = await queryOne<ProfileRow>("select face_descriptor_enc from user_biometric_profiles where user_id = $1 and is_active", [userId])
  if (!r) return null
  try {
    return decryptDescriptor(r.face_descriptor_enc)
  } catch {
    return null // encrypted with a different key: the traveller needs to scan again
  }
}

export async function saveBiometricProfile(userId: string, descriptor: number[]) {
  await query(
    `insert into user_biometric_profiles (user_id, biometric_profile_id, face_descriptor_enc, last_verified_at) values ($1, $2, $3, now())
     on conflict (user_id) do update set face_descriptor_enc = excluded.face_descriptor_enc, is_active = true,
       consent_given = true, consent_timestamp = now(), last_verified_at = now(), updated_at = now()`,
    [userId, `NVG-${crypto.randomBytes(4).toString("hex").toUpperCase()}`, encryptDescriptor(descriptor)]
  )
  return (await getBiometricProfile(userId))!
}

/** Permanently erases the face profile and any face pass that hasn't been used yet. */
export async function deleteBiometricProfile(userId: string) {
  await tx(async (c) => {
    await c.query("delete from user_biometric_profiles where user_id = $1", [userId])
    await c.query(
      `update smart_checkins set face_descriptor_enc = null, token_hash = null, updated_at = now(),
         status = case when status = 'registered' then 'cancelled' else status end
       where method = 'digiyatra' and booking_id in (select id from bookings where user_id = $1)`, [userId])
  })
}
