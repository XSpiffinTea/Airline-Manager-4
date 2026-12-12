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
        console.log("Scrolling back toward the top of the list.");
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
        
        console.log(`Setting the repair threshold to ${this.repairWear}%.`);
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
        
        let requestedCount = 0;
        let didScroll = false; 

        // Scroll through the list to load aircraft cards before counting them.
        console.log("[Maintenance] Scrolling down to load aircraft cards.");
        for (let s = 0; s < 5; s++) {
            await this.page.mouse.wheel(0, 450);
            await GeneralUtils.randomSleep(200, 450);
        }
        await GeneralUtils.randomSleep(1000, 1500);

        // Return to the top so the review starts with the first aircraft.
        await this.page.mouse.wheel(0, -2500);
        await GeneralUtils.randomSleep(800, 1200);

        // The summary also has a white background. Only aircraft have the check control.
        const panel = this.page.locator('#maintPlanAction');
        const aircraftCards = panel.locator('.opa-check:visible');
        const cardsCount = await aircraftCards.count();
        console.log(`[Task] Checking ${cardsCount} aircraft cards for A-checks due within ${this.hoursCheck} hours.`);

        for (let i = 0; i < cardsCount; i++) {
            // Selecting a card can refresh the list, so look it up again by index.
            const cardElement = aircraftCards.nth(i);
            
            try {
                await cardElement.waitFor({ state: 'attached', timeout: 3000 });
            } catch (e) {
                console.log(`[Warning] Aircraft card ${i} did not appear in time. Skipping it.`);
                continue;
            }

            // Read only the hours field. Aircraft names can contain numbers too.
            const fields = await cardElement.locator(':scope > b').allInnerTexts();
            const hoursText = fields.length === 1 ? fields[0].trim() : '';
            const hoursRemaining = /^\d+$/.test(hoursText) ? Number(hoursText) : null;

            // Use the red warning only when the hours are unreadable.
            let needsCheck = false;
            let selectionReason = "";

            if (hoursRemaining !== null) {
                if (hoursRemaining <= this.hoursCheck) {
                    needsCheck = true;
                    selectionReason = `${hoursRemaining} hours remaining, at or below the ${this.hoursCheck}-hour threshold`;
                }
            } else if (await cardElement.locator('.text-danger').count() > 0) {
                needsCheck = true;
                selectionReason = "red warning (.text-danger) with no readable hours";
            }

            if (needsCheck) {
                console.log(`[Maintenance] Selecting aircraft card ${i} (${selectionReason})`);

                await cardElement.scrollIntoViewIfNeeded();
                await GeneralUtils.randomSleep(400, 800);

                // Remember whether a card still extends beyond the screen after scrolling.
                const boxBefore = await cardElement.boundingBox();
                const viewport = this.page.viewportSize();
                if (boxBefore && viewport && (boxBefore.y + boxBefore.height > viewport.height || boxBefore.y < 0)) {
                    didScroll = true; 
                }

                await GeneralUtils.moveAndClick(this.page, cardElement);
                requestedCount++;

                // Let the list update before checking the next card.
                await GeneralUtils.randomSleep(1500, 2500);
            }
        }

        if (requestedCount === 0) {
            console.log("[Maintenance] No aircraft selected for a bulk check.");
            return;
        }

        if (didScroll) {
            await this.scrollBackToTop();
        } else {
            await GeneralUtils.randomSleep(1000, 2000);
        }

        // Confirm the game registered the selections before submitting the batch.
        const selectedCount = Number(await panel.locator('#dataAc').innerText());
        if (selectedCount !== requestedCount) {
            console.warn(`[Maintenance] Expected ${requestedCount} selections, found ${selectedCount}. Skipping bulk check.`);
            return;
        }

        // The game marks the button inactive with a CSS class.
        const submitButton = panel.locator('#bulk-check-btn:not(.not-active)');
        if (!(await submitButton.isVisible())) {
            console.warn('[Maintenance] The bulk check button is inactive. Skipping submission.');
            return;
        }
        await submitButton.click({ timeout: 10000 });
        console.log(`[Maintenance] Requested A-checks for ${selectedCount} aircraft.`);
    }
}

