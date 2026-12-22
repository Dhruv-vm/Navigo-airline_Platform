"use client"

// On-device face detection, landmarks and recognition (face-api, TensorFlow.js).
// Camera frames never leave the browser. Only the 128-number descriptor is sent.
import { DESCRIPTOR_LENGTH, faceDistance } from "@/lib/face-match"

type Point = { x: number; y: number }
type Detection = { detection: { box: { x: number; y: number; width: number; height: number }; score: number }; landmarks: { positions: Point[] } }
/* eslint-disable @typescript-eslint/no-explicit-any */
type FaceApi = any

let loading: Promise<FaceApi> | null = null
export function loadFaceModels(): Promise<FaceApi> {
  loading ??= (async () => {
    const api: FaceApi = await import("@vladmandic/face-api/dist/face-api.esm.js" as string)
    try {
      await api.tf.setBackend("webgl")
    } catch {
      await api.tf.setBackend("cpu")
    }
    await api.tf.ready()
    await Promise.all([api.nets.tinyFaceDetector, api.nets.faceLandmark68Net, api.nets.faceRecognitionNet].map((n: any) => n.loadFromUri("/models")))
    return api
  })().catch((e) => { loading = null; throw e })
  return loading
}

export type Turn = "left" | "right"
export type ScanStep = "searching" | "align" | "turn" | "return" | "capturing" | "done"
export type ScanUpdate = { step: ScanStep; message: string; progress: number }

/** 0.5 when facing the camera. Rises as the person turns to their own left. */
const yawOf = (p: Point[]) => (p[30].x - p[0].x) / Math.max(1, p[16].x - p[0].x)

/** The closest person plus anyone nearly as close. People further back in a queue don't count. */
function nearest<T extends Detection>(found: T[]): T[] {
  const sorted = [...found].sort((a, b) => b.detection.box.height - a.detection.box.height)
  return sorted.filter((f) => f.detection.box.height > sorted[0].detection.box.height * 0.55)
}

/**
 * Runs the whole scan: find one centred face, ask for a random head turn (a printed photo or still
 * image can't do it), then average several frames into one descriptor.
 * Resolves null if cancelled.
 */
export async function scanFace(video: HTMLVideoElement, onUpdate: (u: ScanUpdate) => void, signal: AbortSignal): Promise<number[] | null> {
  const api = await loadFaceModels()
  const options = new api.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
  const turn: Turn = Math.random() < 0.5 ? "left" : "right"
  let step: "align" | "turn" | "return" = "align"
  let steady = 0
  let misses = 0
  let straight = 0.5 // this person's own reading when looking at the camera
  let turnStarted = 0
  let first: number[] | null = null
  const samples: number[][] = []
  const reset = () => { step = "align"; steady = 0; first = null; samples.length = 0 }

  const describe = async (): Promise<number[] | null> => {
    const found = nearest<Detection & { descriptor: Float32Array }>(await api.detectAllFaces(video, options).withFaceLandmarks().withFaceDescriptors())
    return found.length === 1 ? Array.from(found[0].descriptor) : null
  }

  while (!signal.aborted) {
    await new Promise((r) => setTimeout(r, 40))
    if (video.readyState < 2 || !video.videoWidth) continue
    const faces = nearest<Detection>(await api.detectAllFaces(video, options).withFaceLandmarks())
    if (signal.aborted) return null

    if (faces.length === 0) {
      if (++misses > 4) { reset(); onUpdate({ step: "searching", message: "Put your face inside the oval", progress: 0 }) }
      continue
    }
    misses = 0
    if (faces.length > 1) { reset(); onUpdate({ step: "searching", message: "Only one person at a time, please", progress: 0 }); continue }

    const { box } = faces[0].detection
    const size = box.height / video.videoHeight
    const cx = (box.x + box.width / 2) / video.videoWidth
    const cy = (box.y + box.height / 2) / video.videoHeight
    const yaw = yawOf(faces[0].landmarks.positions)
    const facing = yaw > 0.4 && yaw < 0.6

    if (step === "align") {
      const problem = size < 0.28 ? "Move a little closer" : size > 0.85 ? "Move back a little" : Math.abs(cx - 0.5) > 0.16 || Math.abs(cy - 0.5) > 0.2 ? "Center your face in the oval" : !facing ? "Look straight at the camera" : null
      if (problem) { steady = 0; onUpdate({ step: "align", message: problem, progress: 0.08 }); continue }
      onUpdate({ step: "align", message: "Hold still", progress: 0.1 + steady * 0.07 })
      if (++steady < 3) continue
      first = await describe()
      if (!first) continue
      step = "turn"
      steady = 0
      straight = yaw
      turnStarted = Date.now()
    } else if (step === "turn") {
      onUpdate({ step: "turn", message: Date.now() - turnStarted > 6000 ? `Turn a little further to your ${turn}` : `Slowly turn your head to your ${turn}`, progress: 0.4 })
      if (turn === "left" ? yaw - straight > 0.12 : straight - yaw > 0.12) step = "return"
    } else {
      onUpdate({ step: samples.length ? "capturing" : "return", message: samples.length ? "Hold still" : "Great. Now look straight ahead", progress: 0.65 + samples.length * 0.08 })
      if (Math.abs(yaw - straight) > 0.07 || size < 0.22) continue
      const v = await describe()
      if (!v) continue
      // The face after the turn must be the face from before it, or someone swapped in.
      if (faceDistance(v, first!) > 0.5) { reset(); onUpdate({ step: "searching", message: "The face changed. Let's start again", progress: 0 }); continue }
      samples.push(v)
      if (samples.length === 4) {
        onUpdate({ step: "done", message: "Scan complete", progress: 1 })
        return Array.from({ length: DESCRIPTOR_LENGTH }, (_, i) => samples.reduce((sum, s) => sum + s[i], 0) / samples.length)
      }
    }
  }
  return null
}

export async function openCamera(facingMode: "user" | "environment"): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(window.isSecureContext ? "This browser can't use a camera. Try Chrome, Safari or Edge." : "Cameras only work on a secure (https) address or on localhost.")
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode, width: { ideal: 960 }, height: { ideal: 720 } }, audio: false })
  } catch (e) {
    const name = (e as DOMException).name
    if (name === "NotAllowedError") throw new Error("Camera access is blocked. Allow the camera for this site in your browser's address bar, then try again.")
    if (name === "NotFoundError" || name === "OverconstrainedError") throw new Error("No camera was found. Connect one, or open this page on your phone.")
    if (name === "NotReadableError") throw new Error("Another app is using your camera. Close it, then try again.")
    throw new Error("The camera couldn't start. Please try again.")
  }
}
