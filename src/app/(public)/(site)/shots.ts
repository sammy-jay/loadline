import type { StaticImageData } from "next/image";
import ago from "../../../../public/landing/ago.webp";
import backload from "../../../../public/landing/backload.webp";
import bills from "../../../../public/landing/bills.webp";
import inventory from "../../../../public/landing/inventory.webp";
import offline from "../../../../public/landing/offline.webp";
import rentals from "../../../../public/landing/rentals.webp";
import reports from "../../../../public/landing/reports.webp";
import service from "../../../../public/landing/service.webp";
import shared from "../../../../public/landing/shared.webp";
import together from "../../../../public/landing/together.webp";
import agoPhone from "../../../../public/landing/ago-phone.webp";
import backloadPhone from "../../../../public/landing/backload-phone.webp";
import billsPhone from "../../../../public/landing/bills-phone.webp";
import inventoryPhone from "../../../../public/landing/inventory-phone.webp";
import offlinePhone from "../../../../public/landing/offline-phone.webp";
import rentalsPhone from "../../../../public/landing/rentals-phone.webp";
import reportsPhone from "../../../../public/landing/reports-phone.webp";
import servicePhone from "../../../../public/landing/service-phone.webp";
import sharedPhone from "../../../../public/landing/shared-phone.webp";
import togetherPhone from "../../../../public/landing/together-phone.webp";

/** Real pages of the sample company, one for each part of the app. */
export const SHOTS: Record<string, StaticImageData> = { ago, backload, bills, inventory, offline, rentals, reports, service, shared, together };
/** The same parts as they look on a phone. */
export const PHONE_SHOTS: Record<string, StaticImageData> = { ago: agoPhone, backload: backloadPhone, bills: billsPhone, inventory: inventoryPhone, offline: offlinePhone, rentals: rentalsPhone, reports: reportsPhone, service: servicePhone, shared: sharedPhone, together: togetherPhone };
