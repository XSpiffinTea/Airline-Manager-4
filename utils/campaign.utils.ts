import { Page } from "@playwright/test";
import { GeneralUtils } from "./general.utils";

export class CampaignUtils {
    page: Page;

    increaseAirlineReputation: boolean = false;
    campaignType: number = 1;
    campaignDuration: number = 4;

    constructor(page: Page) {
        if(process.env.INCREASE_AIRLINE_REPUTATION === 'true') {
            this.increaseAirlineReputation = true;
            this.campaignType = parseInt(process.env.CAMPAIGN_TYPE!);
            this.campaignDuration = parseInt(process.env.CAMPAIGN_DURATION!);
        }

        this.page = page;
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

    // Open the dropdown, then select the option by value.
    private async moveAndSelectOption(selectLocator: any, optionValue: string) {
        await this.moveAndClick(selectLocator);
        await GeneralUtils.randomSleep(500, 1000);

        const optionLocator = selectLocator.locator(`option[value="${optionValue}"]`);
        
        await selectLocator.selectOption(optionValue);
        
        await GeneralUtils.randomSleep(400, 800);
    }

    // Skip the purchase if Eco friendly already appears in the campaign list.
    private async createEcoFriendly() {
        const isEcoFriendExists = await this.page.getByRole('cell', { name: ' Eco friendly' }).isVisible();
        if(!isEcoFriendExists) {
            const newCampaignButton = this.page.getByRole('button', { name: ' New campaign' });
            await this.moveAndClick(newCampaignButton);
            await GeneralUtils.randomSleep(1000, 2000);
            
            const ecoFriendlyCell = this.page.getByRole('cell', { name: 'Eco-friendly Increases' });
            await this.moveAndClick(ecoFriendlyCell);
            await GeneralUtils.randomSleep(1000, 2000);
            
            const buyButton = this.page.getByRole('button', { name: '$' });
            await this.moveAndClick(buyButton);

            console.log("Eco Friendly Campaign Created Successfully!");
        }
    }

    private async createReputation() {
        const campaignType = this.campaignType.toString();
        // The dropdown uses four-hour blocks. An 8-hour campaign uses option 2.
        const durationOption = (Math.floor(this.campaignDuration / 4) || 1).toString();

        // Check for an active reputation campaign before buying another one.
        const isAirlineReputationExists = await this.page.getByRole('cell', { name: ' Airline reputation' }).isVisible();
        if (!isAirlineReputationExists) {
            const newCampaignButton = this.page.getByRole('button', { name: ' New campaign' });
            await this.moveAndClick(newCampaignButton);
            await GeneralUtils.randomSleep(1000, 2000);
            
            const increaseReputationCell = this.page.getByRole('cell', { name: 'Increase airline reputation' });
            await this.moveAndClick(increaseReputationCell);
            await GeneralUtils.randomSleep(1000, 2000);
            
            const durationSelect = this.page.locator('#dSelector');
            await this.moveAndSelectOption(durationSelect, durationOption);
            await GeneralUtils.randomSleep(1000, 2000);
            
            // Buy from the row for the configured campaign type.
            const targetCampaignButton = this.page.locator(`tr:has(td:has-text("Campaign ${campaignType}")) .btn-danger`);
            await this.moveAndClick(targetCampaignButton);

            console.log("Increased Airline Reputation Successfully!");
        }
    }

    public async createCampaign() {
        console.log('Create Campaign Started...')

        const marketingButton = this.page.getByRole('button', { name: ' Marketing' });
        await this.moveAndClick(marketingButton);

        await GeneralUtils.randomSleep(1500, 3000);

        // Always check Eco friendly. Only check reputation when the setting is enabled.
        await this.createEcoFriendly();
        await GeneralUtils.randomSleep(1500, 3000);

        if(this.increaseAirlineReputation) {
            await this.createReputation();
        }

        console.log('Campaign Created Finished!');
    }
}
