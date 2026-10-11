import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { getDb } from "./firebase";
import type { CheckResult } from "./types";

const DEVICE_KEY = "itercheck.deviceId";
const COLLECTION = "checks";
const MAX_HISTORY = 25;

// No auth: each browser gets a random id and only queries its own history.
function getDeviceId(): string {
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

export async function loadHistory(): Promise<CheckResult[]> {
  if (typeof window === "undefined") return [];
  try {
    const snap = await getDocs(
      query(
        collection(getDb(), COLLECTION),
        where("deviceId", "==", getDeviceId()),
        orderBy("createdAt", "desc"),
        limit(MAX_HISTORY),
      ),
    );
    return snap.docs.map((d) => {
      const data = { ...d.data(), id: d.id } as CheckResult & { deviceId?: string };
      delete data.deviceId;
      return data;
    });
  } catch (err) {
    console.error("Failed to load history", err);
    return [];
  }
}

export async function saveToHistory(result: CheckResult): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const { id, ...data } = result;
    const docData: Record<string, unknown> = {
      ...data,
      deviceId: getDeviceId(),
    };
    for (const key of Object.keys(docData)) {
      if (docData[key] === undefined) {
        delete docData[key];
      }
    }
    await setDoc(doc(getDb(), COLLECTION, id), docData);
  } catch (err) {
    // History is best-effort; a failed save must not break the result view.
    console.error("Failed to save history", err);
  }
}

export async function deleteFromHistory(id: string): Promise<void> {
  try {
    await deleteDoc(doc(getDb(), COLLECTION, id));
  } catch (err) {
    console.error("Failed to delete history item", err);
  }
}
