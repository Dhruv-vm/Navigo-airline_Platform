"use client"
import { useState, type InputHTMLAttributes } from "react"
import { Eye, EyeOff } from "lucide-react"

export default function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className="input !pr-12" />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1 top-1 grid h-[38px] w-10 place-items-center rounded-[9px] text-muted hover:text-white">{show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}</button>
    </div>
  )
}
