import { NextResponse } from "next/server"
import { getUserFromRequest } from "@/lib/auth"
import { deleteBiometricProfile, getBiometricProfile, saveBiometricProfile } from "@/lib/biometrics"
import { isDescriptor } from "@/lib/face-match"

const unauthenticated = () => NextResponse.json({ error: "Please log in first." }, { status: 401 })

export async function GET(req: Request) {
  const user = getUserFromRequest(req)
  if (!user) return unauthenticated()
  try {
    const profile = await getBiometricProfile(user.userId)
    return NextResponse.json({ hasProfile: !!profile, profile })
  } catch (err) {
    console.error("Biometric profile read failed:", err)
    return NextResponse.json({ error: "Failed to load face profile" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const user = getUserFromRequest(req)
  if (!user) return unauthenticated()
  if (user.isAdmin) return NextResponse.json({ error: "Face profiles belong to passenger accounts." }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  if (body.consent !== true) return NextResponse.json({ error: "Consent is required to save a face profile." }, { status: 400 })
  if (!isDescriptor(body.descriptor)) return NextResponse.json({ error: "The face scan was incomplete. Please scan again." }, { status: 400 })
  try {
    return NextResponse.json({ success: true, profile: await saveBiometricProfile(user.userId, body.descriptor) })
  } catch (err) {
    console.error("Biometric profile save failed:", err)
    return NextResponse.json({ error: "Failed to save face profile" }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const user = getUserFromRequest(req)
  if (!user) return unauthenticated()
  try {
    await deleteBiometricProfile(user.userId)
    return NextResponse.json({ success: true, message: "Your face profile has been permanently deleted." })
  } catch (err) {
    console.error("Biometric profile delete failed:", err)
    return NextResponse.json({ error: "Failed to delete face profile" }, { status: 500 })
  }
}
