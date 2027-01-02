import { Locator, Page } from "@playwright/test";
import { GeneralUtils } from "./general.utils";

export class CampaignUtils {
    page: Page;

    increaseAirlineReputation: boolean = false;
    campaignType: number = 1;
    campaignDuration: number = 4;
    minBalance: number = 5000000;

    constructor(page: Page) {
        if(process.env.INCREASE_AIRLINE_REPUTATION === 'true') {
            this.increaseAirlineReputation = true;
            this.campaignType = parseInt(process.env.CAMPAIGN_TYPE!);
            this.campaignDuration = parseInt(process.env.CAMPAIGN_DURATION!);
            // Money to keep after buying. A value such as 5M becomes NaN, which blocks the purchase.
            this.minBalance = Number(process.env.CAMPAIGN_MIN_BALANCE || this.minBalance);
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

        // Buying Eco friendly hides the campaign list, so open Marketing again.
        const marketingButton = this.page.getByRole('button', { name: ' Marketing' });
        await this.moveAndClick(marketingButton);
        await GeneralUtils.randomSleep(1500, 3000);

        // Eco friendly is always bought first, so seeing it means the list has loaded.
        const activeCampaigns = this.page.locator('#active-campaigns');
        await activeCampaigns.getByRole('cell', { name: ' Eco friendly' }).waitFor({ state: 'visible' });

        // Check for an active reputation campaign before buying another one.
        // Any second row counts, because the game's label for it is not verified yet.
        const isAirlineReputationExists = await activeCampaigns.locator('tr').count() > 1;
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

            // Accept only digits and commas. Anything else becomes NaN.
            const readNumber = async (locator: Locator) => {
                const text = (await locator.innerText()).replaceAll(',', '').trim();
                return /^\d+$/.test(text) ? parseInt(text) : NaN;
            }

            const price = await readNumber(targetCampaignButton.locator('span'));
            const balance = await readNumber(this.page.locator('#headerAccount'));

            // NaN fails this check, so an unreadable value never leads to a purchase.
            if (price > 0 && balance - price >= this.minBalance) {
                await this.moveAndClick(targetCampaignButton);
                console.log(`Increased Airline Reputation Successfully! Price: ${price}, balance before: ${balance}`);
            } else {
                console.log(`Skipped reputation campaign because of low balance or an unreadable value. Price: ${price}, balance: ${balance}, minimum to keep: ${this.minBalance}`);
            }
        } else {
            console.log('Skipped reputation campaign because a campaign is already active.');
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
            // Playwright waits forever for a missing element by default. Limit it so departures still run.
            this.page.setDefaultTimeout(10000);
            try {
                await this.createReputation();
            } catch (error) {
                console.log('An error interrupted the reputation campaign. Continuing.', (error as Error).message.split('\n')[0]);
            }
            this.page.setDefaultTimeout(0);
        }

        console.log('Campaign Created Finished!');
    }
}
