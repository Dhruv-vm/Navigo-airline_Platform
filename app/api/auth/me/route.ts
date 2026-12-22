import { NextResponse } from "next/server"
import jwt from "jsonwebtoken"
import { getJwtSecret } from "@/lib/secret"
import { ADMIN_ACCOUNTS } from "@/lib/admin-auth"
import { db } from "@/lib/db"
import { USER_COOKIE, sessionToken } from "@/lib/auth-cookie"

export async function GET(req: Request) {
  try {
    const token = sessionToken(req, USER_COOKIE)

    if (!token) {
      return NextResponse.json(
        { error: "Not signed in" },
        { status: 401 }
      )
    }

    // VERIFY TOKEN
    const secret = getJwtSecret()
    const decoded = jwt.verify(token, secret) as { userId?: string; isAdmin?: boolean; role?: string }

    // CHECK IF ADMIN USER
    if (decoded.isAdmin || decoded.role || (typeof decoded.userId === "string" && decoded.userId.startsWith("adm-"))) {
      const admin = ADMIN_ACCOUNTS.find((a) => a.id === decoded.userId)
      if (admin) {
        return NextResponse.json({
          user: {
            id: admin.id,
            name: admin.name,
            email: admin.email,
            role: admin.role,
            isAdmin: true,
          },
        })
      }
    }

    // GET USER FROM DB
    const { data: user, error } = await db
      .from("users")
      .select("id, name, email")
      .eq("id", decoded.userId)
      .maybeSingle()

    if (error || !user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      )
    }

    return NextResponse.json({
      user,
    })

  } catch {
    
    return NextResponse.json(
      { error: "Invalid token" },
      { status: 401 }
    )
  }
}