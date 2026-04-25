import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, collection } from 'firebase/firestore';
import fs from 'fs/promises';
import path from 'path';

// Note: This script is intended to be run in a Node environment or via a temporary dev UI.
// For AI Studio, we'll provide it as a utility.

const firebaseConfig = JSON.parse(await fs.readFile(path.join(process.cwd(), 'firebase-applet-config.json'), 'utf-8'));
const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

async function seedData() {
  try {
    const data = JSON.parse(await fs.readFile(path.join(process.cwd(), 'data.json'), 'utf-8'));
    
    console.log("Starting Seeding...");

    // Seed Users
    if (data.users) {
      console.log(`Seeding ${data.users.length} users into Firestore...`);
      for (const user of data.users) {
        // We use user.id or employeeId as the document ID
        await setDoc(doc(db, 'users', user.id || user.employeeId), user);
        console.log(`- Seeded ${user.name} (${user.employeeId})`);
      }
      console.log("Note: Users must still be created in Firebase Authentication console or via a management script to log in.");
    }

    // Seed Tasks
    if (data.tasks) {
      console.log(`Seeding ${data.tasks.length} tasks...`);
      for (const task of data.tasks) {
        await setDoc(doc(db, 'tasks', task.id), task);
      }
    }

    // Seed Attendance
    if (data.attendanceRecords) {
      console.log(`Seeding ${data.attendanceRecords.length} attendance records...`);
      for (const att of data.attendanceRecords) {
        await setDoc(doc(db, 'attendance', att.id), att);
      }
    }

    // Seed Notifications
    if (data.notifications) {
      console.log(`Seeding ${data.notifications.length} notifications...`);
      for (const notif of data.notifications) {
        await setDoc(doc(db, 'notifications', notif.id), notif);
      }
    }

    console.log("Seeding Completed Successfully!");
  } catch (error) {
    console.error("Seeding Failed:", error);
  }
}

seedData();
