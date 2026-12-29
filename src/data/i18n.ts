import type { AppLanguage } from '../types';

export interface Translations {
  welcomeTitle: string;
  welcomeSubtitle: string;
  chooseRolePrompt: string;
  roleStudent: string;
  roleStudentDesc: string;
  roleFaculty: string;
  roleFacultyDesc: string;
  roleVisitor: string;
  roleVisitorDesc: string;
  guestModeNote: string;
  whereDoIGo: string;
  destAdmissions: string;
  destVC: string;
  destFees: string;
  destLibrary: string;
  destRegistrar: string;
  guidedTour: string;
  guidedTourDesc: string;
  startTour: string;
  nextStop: string;
  prevStop: string;
  stopTour: string;
  gettingHere: string;
  gettingHereDesc: string;
  originBarasat: string;
  originAirport: string;
  originSealdah: string;
  originKolkata: string;
  planOnMap: string;
  noLiveDataNote: string;
  dataOnlyNote: string;
  languageLabel: string;
  switchRole: string;
}

export const TRANSLATIONS: Record<AppLanguage, Translations> = {
  en: {
    welcomeTitle: 'Welcome to RouteMind AI',
    welcomeSubtitle: 'Brainware University Campus & Route Planner — No API keys, no login required',
    chooseRolePrompt: 'Who are you visiting as today?',
    roleStudent: 'Student',
    roleStudentDesc: 'Commute from home/Barasat, running-late ETA, safe night route, saved places',
    roleFaculty: 'Faculty',
    roleFacultyDesc: 'Gate to parking to cabin, seminar room sharing, multi-building day route',
    roleVisitor: 'Visitor',
    roleVisitorDesc: 'Guest mode, "Where do I go?" menu, guided 3D campus tour, Bengali & Hindi',
    guestModeNote: 'Guest Mode active — no login required.',
    whereDoIGo: 'Where do I go?',
    destAdmissions: 'Admissions enquiry',
    destVC: 'Meet the Vice Chancellor',
    destFees: 'Pay fees',
    destLibrary: 'Visit the library',
    destRegistrar: 'Find the Registrar',
    guidedTour: 'Guided Campus Tour (Buildings I – IX)',
    guidedTourDesc: 'Explore every building with short descriptions and a 3D fly-through.',
    startTour: 'Start 3D Tour',
    nextStop: 'Next Building',
    prevStop: 'Previous',
    stopTour: 'Stop Tour',
    gettingHere: 'Getting here',
    gettingHereDesc: 'Free OpenStreetMap road routing to Gate 1 (no live traffic or transit feed).',
    originBarasat: 'Barasat Station',
    originAirport: 'Dum Dum Airport (CCU)',
    originSealdah: 'Sealdah Station',
    originKolkata: 'Kolkata (Esplanade)',
    planOnMap: 'Route on Map',
    noLiveDataNote: 'No verified live data',
    dataOnlyNote: 'Floor and room are directory data only, not an indoor map.',
    languageLabel: 'Language',
    switchRole: 'Switch role',
  },
  bn: {
    welcomeTitle: 'RouteMind AI-তে স্বাগতম',
    welcomeSubtitle: 'ব্রেনওয়্যার ইউনিভার্সিটি ক্যাম্পাস ও রুট প্ল্যানার — কোনো API কী বা লগইন লাগবে না',
    chooseRolePrompt: 'আজ আপনি কীভাবে আসছেন?',
    roleStudent: 'ছাত্র / ছাত্রী',
    roleStudentDesc: 'বারাসাত থেকে যাতায়াত, দ্রুত হাঁটার রুট, রাতের নিরাপদ পথ ও সেভ করা জায়গা',
    roleFaculty: 'শিক্ষক / ফ্যাকাল্টি',
    roleFacultyDesc: 'গেট থেকে পার্কিং ও কেবিন, সেমিনার রুম শেয়ার ও মাল্টি-বিল্ডিং রুট',
    roleVisitor: 'দর্শনার্থী',
    roleVisitorDesc: 'গেস্ট মোড, "কোথায় যাব?" মেনু, গাইডেড 3D ক্যাম্পাস ট্যুর, বাংলা ও হিন্দি',
    guestModeNote: 'গেস্ট মোড চালু আছে — কোনো লগইন প্রয়োজন নেই।',
    whereDoIGo: 'কোথায় যাব?',
    destAdmissions: 'ভর্তি সংক্রান্ত অনুসন্ধান (Admissions)',
    destVC: 'উপাচার্যের (VC) সাথে দেখা করুন',
    destFees: 'ফি জমা দিন (Cash Collection)',
    destLibrary: 'লাইব্রেরি পরিদর্শন করুন',
    destRegistrar: 'রেজিস্ট্রার অফিস খুঁজুন',
    guidedTour: 'গাইডেড ক্যাম্পাস ট্যুর (ভবন I – IX)',
    guidedTourDesc: 'সংক্ষিপ্ত বিবরণ ও 3D ফ্লাই-থ্রু সহ প্রতিটি ভবন দেখুন।',
    startTour: '3D ট্যুর শুরু করুন',
    nextStop: 'পরবর্তী ভবন',
    prevStop: 'আগেরটি',
    stopTour: 'ট্যুর বন্ধ করুন',
    gettingHere: 'কীভাবে আসবেন',
    gettingHereDesc: 'গেট ১ পর্যন্ত বিনামূল্যে OpenStreetMap রুট (লাইভ ট্রাফিক ডেটা নেই)।',
    originBarasat: 'বারাসাত স্টেশন',
    originAirport: 'দমদম বিমানবন্দর (CCU)',
    originSealdah: 'শিয়ালদহ স্টেশন',
    originKolkata: 'কলকাতা (এসপ্ল্যানেড)',
    planOnMap: 'ম্যাপে রুট দেখুন',
    noLiveDataNote: 'কোনো যাচাইকৃত লাইভ ডেটা নেই',
    dataOnlyNote: 'তলা ও রুম নম্বর কেবল তথ্য হিসেবে দেওয়া হয়েছে; ইনডোর ম্যাপ নয়।',
    languageLabel: 'ভাষা',
    switchRole: 'ভূমিকা পরিবর্তন',
  },
  hi: {
    welcomeTitle: 'RouteMind AI में आपका स्वागत है',
    welcomeSubtitle: 'ब्रेनवेयर यूनिवर्सिटी कैंपस व रूट प्लानर — कोई API कुंजी या लॉगिन आवश्यक नहीं',
    chooseRolePrompt: 'आज आप किस रूप में आए हैं?',
    roleStudent: 'छात्र / छात्रा',
    roleStudentDesc: 'बारासात से यात्रा, तेज़ पैदल मार्ग, रात का सुरक्षित रास्ता, सहेजे गए स्थान',
    roleFaculty: 'फैकल्टी / शिक्षक',
    roleFacultyDesc: 'गेट से पार्किंग व केबिन, सेमिनार रूम शेयर, मल्टी-बिल्डिंग डे रूट',
    roleVisitor: 'आगंतुक (Visitor)',
    roleVisitorDesc: 'गेस्ट मोड, "कहाँ जाएँ?" मेनू, गाइडेड 3D कैंपस टूर, बांग्ला व हिंदी',
    guestModeNote: 'गेस्ट मोड सक्रिय है — लॉगिन की आवश्यकता नहीं है।',
    whereDoIGo: 'कहाँ जाएँ?',
    destAdmissions: 'प्रवेश पूछताछ (Admissions)',
    destVC: 'कुलपति (VC) से मिलें',
    destFees: 'शुल्क जमा करें (Cash Collection)',
    destLibrary: 'पुस्तकालय (Library) जाएँ',
    destRegistrar: 'रजिस्ट्रार कार्यालय खोजें',
    guidedTour: 'गाइडेड कैंपस टूर (भवन I – IX)',
    guidedTourDesc: 'संक्षिप्त विवरण और 3D फ्लाई-थ्रू के साथ हर भवन देखें।',
    startTour: '3D टूर शुरू करें',
    nextStop: 'अगला भवन',
    prevStop: 'पिछला',
    stopTour: 'टूर रोकें',
    gettingHere: 'यहाँ कैसे पहुँचें',
    gettingHereDesc: 'गेट 1 तक नि:शुल्क OpenStreetMap रूट (लाइव ट्रैफ़िक डेटा उपलब्ध नहीं)।',
    originBarasat: 'बारासात स्टेशन',
    originAirport: 'दमदम हवाई अड्डा (CCU)',
    originSealdah: 'सियालदह स्टेशन',
    originKolkata: 'कोलकाता (एस्प्लेनेड)',
    planOnMap: 'मैप पर रूट देखें',
    noLiveDataNote: 'कोई सत्यापित लाइव डेटा नहीं',
    dataOnlyNote: 'मंज़िल और कमरा केवल डेटा है, इनडोर मैप नहीं।',
    languageLabel: 'भाषा',
    switchRole: 'भूमिका बदलें',
  },
};

export const LANGUAGE_OPTIONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'hi', label: 'हिन्दी' },
];
