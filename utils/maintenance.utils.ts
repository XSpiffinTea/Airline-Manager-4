import { Page } from "@playwright/test";
import { GeneralUtils } from "./general.utils";

require('dotenv').config();

export class MaintenanceUtils {
    page: Page;
    repairWear: string;
    hoursCheck: number;

    constructor(page: Page) {
        this.page = page;
        // Wear is a percentage. The A-check threshold is in hours remaining.
        this.repairWear = process.env.REPAIR_WEAR || '30';
        this.hoursCheck = parseInt(process.env.HOURS_CHECK || '30', 10);
    }

    // Both bulk checks and repairs start from the Plan panel.
    private async openPlanPanel() {
        const planButton = this.page.getByRole('button', { name: ' Plan' });
        await planButton.waitFor({ state: 'visible', timeout: 15000 });
        
        await GeneralUtils.moveAndClick(this.page, planButton);
    }

    // Open the dropdown, then select the option by value.
    private async moveAndSelectOption(selectLocator: any, optionValue: string) {
        await GeneralUtils.moveAndClick(this.page, selectLocator);
        
        await GeneralUtils.randomSleep(700, 1400); 

        await selectLocator.selectOption(optionValue);
        
        await GeneralUtils.randomSleep(500, 900);
    }

    // Scroll a little past the requested distance in several short steps.
    private async chaoticHumanScroll(targetY: number) {
        const steps = Math.floor(Math.random() * 4) + 3; 
        const totalDistance = targetY > 0 ? targetY + 100 : targetY - 100; 
        const baseDelta = totalDistance / steps;

        for (let j = 0; j < steps; j++) {
            let deltaY = baseDelta;
            let delay = Math.floor(Math.random() * 100) + 50; 

            await this.page.mouse.wheel(0, deltaY);
            await this.page.waitForTimeout(delay);
        }
    }

    // Scroll only when part of the item is above or below the visible area.
    private async humanScrollToElement(element: any) {
        const box = await element.boundingBox();
        const viewport = this.page.viewportSize();

        if (box && viewport) {
            if (box.y + box.height > viewport.height || box.y < 0) {
                const targetY = box.y < 0 ? box.y - 50 : (box.y + box.height) - viewport.height + 100;
                await this.chaoticHumanScroll(targetY);
                await GeneralUtils.randomSleep(500, 1000);
            }
        }
    }

    private async scrollBackToTop() {
        console.log("Melakukan scroll balik ke atas secara manusiawi...");
        const upSteps = Math.floor(Math.random() * 3) + 4;
        for (let k = 0; k < upSteps; k++) {
            const scrollAmount = -(Math.floor(Math.random() * 200) + 200); 
            await this.page.mouse.wheel(0, scrollAmount);
            await GeneralUtils.randomSleep(100, 250); 
        }
        await GeneralUtils.randomSleep(800, 1500); 
    }

    // Set the wear percentage so the game can find aircraft due for repair.
    public async repairPlanes() {
        await this.openPlanPanel();
        await GeneralUtils.randomSleep(1000, 2000);
        
        const bulkRepairButton = this.page.getByRole('button', { name: ' Bulk repair' });
        await GeneralUtils.moveAndClick(this.page, bulkRepairButton);
        await GeneralUtils.randomSleep(1200, 2200);
        
        console.log(`Memilih ambang batas perbaikan ${this.repairWear}% dengan jeda pencarian visual...`);
        const repairPercentSelect = this.page.locator('#repairPct');
        await this.moveAndSelectOption(repairPercentSelect, this.repairWear);
        await GeneralUtils.randomSleep(1200, 2500);
        
        // Skip the repair request if the game reports that no aircraft meet the wear limit.
        const noPlaneExists = await this.page.getByText('There are no aircraft worn to').isVisible();
        if (!noPlaneExists) {
            const planBulkRepairButton = this.page.getByRole('button', { name: 'Plan bulk repair' });
            await GeneralUtils.moveAndClick(this.page, planBulkRepairButton);
        }
    }

    // Review the aircraft one at a time, then submit all selected A-checks together.
    public async checkPlanes() {
        await this.openPlanPanel();
        await GeneralUtils.randomSleep(1000, 2000);
        
        const bulkCheckButton = this.page.getByRole('button', { name: ' Bulk check' });
        await GeneralUtils.moveAndClick(this.page, bulkCheckButton);
        
        await GeneralUtils.randomSleep(3000, 4500);
        
        let clicked = false;
        let didScroll = false; 

        // Scroll through the list to load aircraft cards before counting them.
        console.log("[Maintenance] Melakukan pre-scroll ke bawah panel untuk memuat seluruh komponen kartu...");
        for (let s = 0; s < 5; s++) {
            await this.page.mouse.wheel(0, 450);
            await GeneralUtils.randomSleep(200, 450);
        }
        await GeneralUtils.randomSleep(1000, 1500);

        // Return to the top so the review starts with the first aircraft.
        await this.page.mouse.wheel(0, -2500);
        await GeneralUtils.randomSleep(800, 1200);

        let cardsCount = await this.page.locator('.bg-white').count();
        console.log(`[Task] Mengevaluasi ${cardsCount} kartu pesawat dari atas ke bawah (Ambang batas: <= ${this.hoursCheck} jam)...`);

        for (let i = 0; i < cardsCount; i++) {
            // Selecting a card can refresh the list, so look it up again by index.
            const cardElement = this.page.locator('.bg-white').nth(i);
            
            try {
                await cardElement.waitFor({ state: 'attached', timeout: 3000 });
            } catch (e) {
                console.log(`[Warning] Kartu indeks ${i} tidak merespon/hilang. Lanjut ke kartu berikutnya.`);
                continue;
            }

            // Try bringing the card into view once. Skip it if it is still hidden.
            if (!(await cardElement.isVisible())) {
                await cardElement.scrollIntoViewIfNeeded();
                await GeneralUtils.randomSleep(300, 600);
                if (!(await cardElement.isVisible())) continue;
            }

            // Select an aircraft when its remaining hours are at or below the limit,
            // even if the card shows no warning.
            const cardText = await cardElement.innerText();
            
            const hasDangerText = await cardElement.locator('.text-danger').count() > 0;
            
            // Look for the number below "Hours to check" or before an hour unit.
            const hourMatch = cardText.match(/hours\s*to\s*check\s*[\r\n\s]*(\d+)/i) || cardText.match(/(\d+)\s*(?=hr|hour|jam)/i);
            let hoursRemaining = null; 
            
            if (hourMatch) {
                hoursRemaining = parseInt(hourMatch[1], 10);
            } else {
                // As a last resort, treat the first number on the card as hours remaining.
                const backupMatch = cardText.match(/\d+/);
                if (backupMatch) hoursRemaining = parseInt(backupMatch[0], 10);
            }

            // Use the red warning only if the card has no readable number.
            let harusDiCheck = false;
            let alasan = "";

            if (hoursRemaining !== null) {
                if (hoursRemaining <= this.hoursCheck) {
                    harusDiCheck = true;
                    alasan = `Sisa ${hoursRemaining} jam (Di bawah/sama dengan batas ${this.hoursCheck} jam) [Berdasarkan Angka Teks]`;
                }
            } else if (hasDangerText) {
                harusDiCheck = true;
                alasan = "Gagal membaca teks angka, tetapi terdeteksi warna merah (.text-danger)";
            }

            if (harusDiCheck) {
                console.log(`[Preventif] Klik kartu pesawat indeks ${i} karena: ${alasan}`);

                await cardElement.scrollIntoViewIfNeeded();
                await GeneralUtils.randomSleep(400, 800);

                // Remember whether a card still extends beyond the screen after scrolling.
                const boxBefore = await cardElement.boundingBox();
                const viewport = this.page.viewportSize();
                if (boxBefore && viewport && (boxBefore.y + boxBefore.height > viewport.height || boxBefore.y < 0)) {
                    didScroll = true; 
                }

                await GeneralUtils.moveAndClick(this.page, cardElement);
                clicked = true;

                // Let the list update before checking the next card.
                await GeneralUtils.randomSleep(1500, 2500);
            }
        }

        // Only submit a bulk check if at least one aircraft was selected.
        if (clicked) {
            if (didScroll) {
                await this.scrollBackToTop();
            } else {
                await GeneralUtils.randomSleep(1000, 2000);
            }
            
            const planBulkCheckButton = this.page.getByRole('button', { name: 'Plan bulk check' });
            await GeneralUtils.moveAndClick(this.page, planBulkCheckButton);
            console.log("[Maintenance] Batch bulk check berhasil dieksekusi!");
        } else {
            console.log("[Preventif] Selesai. Semua pesawat dalam kondisi aman di atas batas jam terbang.");
        }
    }
}

