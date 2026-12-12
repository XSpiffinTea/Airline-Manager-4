import { Page } from "@playwright/test";
import { GeneralUtils } from "./general.utils";

export class FleetUtils {
    page : Page;
    maxTry : number;

    constructor(page : Page) {
        this.page = page;
        this.maxTry = 8;
    }

    // Move the pointer in small steps, then land on the exact target.
    private async humanMouseMove(targetX: number, targetY: number) {
        const steps = Math.floor(Math.random() * 5) + 5;
        let currentX = targetX + (Math.random() * 200 - 100);
        let currentY = targetY + (Math.random() * 200 - 100);

        for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            const noiseX = (Math.random() - 0.5) * 5;
            const noiseY = (Math.random() - 0.5) * 5;
            
            const x = currentX + (targetX - currentX) * t + noiseX;
            const y = currentY + (targetY - currentY) * t + noiseY;

            await this.page.mouse.move(x, y);
            await this.page.waitForTimeout(Math.floor(Math.random() * 20) + 10);
        }
        await this.page.mouse.move(targetX, targetY);
    }

    // Move inside the control, away from its edges. The shared helper handles the click.
    private async moveAndClick(locator: any) {
        const box = await locator.boundingBox();
        if (box) {
            const paddingX = box.width * 0.15;
            const paddingY = box.height * 0.15;

            const randomX = box.x + paddingX + (Math.random() * (box.width - (paddingX * 2)));
            const randomY = box.y + paddingY + (Math.random() * (box.height - (paddingY * 2)));

            await this.humanMouseMove(randomX, randomY);
            await GeneralUtils.randomSleep(200, 500);
        }
        await GeneralUtils.humanClick(this.page, locator);
    }

    public async departPlanes() {
        let departAllVisible = await this.page.locator('#departAll').isVisible();
        console.log('Looking if there are any planes to be departed...')

        // Depart All sends up to 20 aircraft at a time. Limit the number of batches
        // in case the button stays visible.
        let count = 0; 
        while(departAllVisible && count < this.maxTry) {
            console.log('Departing 20 or less...');

            let departAll = this.page.locator('#departAll');
            
            // Listen for the route response before clicking so we catch fast replies.
            await Promise.all([
                this.page.waitForResponse(response => 
                    response.url().includes('route') && response.status() === 200, 
                    { timeout: 10000 }
                ).catch(() => console.log('Timeout waiting for API, doing fallback sleep')),
                this.moveAndClick(departAll)
            ]);

            // Give the routes panel time to update even if the response timed out.
            await GeneralUtils.randomSleep(1500, 3000);
            
            // Stop if the game says some aircraft cannot depart.
            const cantDepartPlane = await this.page.getByText('×Unable to departSome A/C was').isVisible();
            if(cantDepartPlane)
                break;

            // Check whether another batch is ready after each departure.
            departAllVisible = await this.page.locator('#departAll').isVisible();
            count++;
        }
        console.log('Departed operations finished.');
    }
}
