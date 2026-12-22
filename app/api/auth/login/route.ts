import { getJwtSecret } from "@/lib/secret"
import { db } from "@/lib/db"
import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import jwt from "jsonwebtoken"
import { signAdminToken, verifyAdminCredentials } from "@/lib/admin-auth"
import { LIMITS, clientIp, limit } from "@/lib/rate-limit"
import { ADMIN_COOKIE, ADMIN_MAX_AGE, USER_COOKIE, USER_MAX_AGE, setSessionCookie } from "@/lib/auth-cookie"

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { email, password } = body
    const blocked = await limit([["login-ip", clientIp(req), LIMITS.loginIp, LIMITS.loginWindow], ["login-email", String(email || ""), LIMITS.loginEmail, LIMITS.loginWindow]])
    if (blocked) return blocked

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 })
    }

    // 🌟 1️⃣ CHECK ADMIN CREDENTIALS FIRST
    const adminUser = verifyAdminCredentials(email, password)
    if (adminUser) {
      const token = signAdminToken(adminUser)

      return setSessionCookie(NextResponse.json({
        message: "Admin authentication successful",
        isAdmin: true,
        role: adminUser.role,
        admin: adminUser,
        user: {
          id: adminUser.id,
          name: adminUser.name,
          email: adminUser.email,
          role: adminUser.role,
        },
      }), ADMIN_COOKIE, token, ADMIN_MAX_AGE)
    }

    // 2️⃣ FIND STANDARD PASSENGER USER IN DATABASE
    const cleanEmail = email.trim().toLowerCase()
    const { data: user, error } = await db
      .from("users")
      .select("id, name, email, password")
      .eq("email", cleanEmail)
      .maybeSingle()

    if (error || !user) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      )
    }

    // 2️⃣ CHECK PASSWORD
    const isMatch = await bcrypt.compare(password, user.password)

    if (!isMatch) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      )
    }

    // 3️⃣ CREATE TOKEN
    const secret = getJwtSecret()
    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
      },
      secret,
      { expiresIn: "7d" }
    )

    // 4️⃣ RETURN RESPONSE
    return setSessionCookie(NextResponse.json({
      message: "Login successful",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    }), USER_COOKIE, token, USER_MAX_AGE)

  } catch {
    console.error("Login server error")
    return NextResponse.json(
      { error: "An unexpected error occurred during login" },
      { status: 500 }
    )
  }
}