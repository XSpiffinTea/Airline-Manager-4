import { ConsoleMessage, Page, errors } from "@playwright/test";

require('dotenv').config();

export class GeneralUtils {
    username : string;
    password : string;
    page : Page;

    constructor(page : Page) {
        this.username = process.env.EMAIL!;
        this.password = process.env.PASSWORD!;
        this.page = page;
    }

    public static async sleep(ms: number) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    public static async randomSleep(min: number, max: number) {
        const ms = Math.floor(Math.random() * (max - min + 1) + min);
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // Move the pointer in small steps, then land on the exact target.
    public static async humanMouseMove(page: Page, targetX: number, targetY: number) {
        const steps = Math.floor(Math.random() * 5) + 6; 
        let currentX = targetX + (Math.random() * 200 - 100);
        let currentY = targetY + (Math.random() * 200 - 100);

        for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            const noiseX = (Math.random() - 0.5) * 5;
            const noiseY = (Math.random() - 0.5) * 5;
            
            const x = currentX + (targetX - currentX) * t + noiseX;
            const y = currentY + (targetY - currentY) * t + noiseY;

            await page.mouse.move(x, y);
            await page.waitForTimeout(Math.floor(Math.random() * 15) + 10);
        }
        await page.mouse.move(targetX, targetY);
    }

    // The timeout controls how long this click waits for the element to appear.
    public static async moveAndClick(page: Page, locator: any, customTimeout = 10000) {
        await locator.waitFor({ state: 'visible', timeout: customTimeout });
        const box = await locator.boundingBox();
        
        if (box) {
            // Keep the click away from the edges of the control.
            const paddingX = box.width * 0.15;
            const paddingY = box.height * 0.15;

            const randomX = box.x + paddingX + (Math.random() * (box.width - (paddingX * 2)));
            const randomY = box.y + paddingY + (Math.random() * (box.height - (paddingY * 2)));

            await this.humanMouseMove(page, randomX, randomY);
            await this.randomSleep(200, 500); 

            // Pause briefly between pressing and releasing the mouse button.
            await page.mouse.down();
            await this.randomSleep(80, 220); 
            await page.mouse.up();
        } else {
            // If the control has no screen position yet, let Playwright handle the click.
            await locator.click();
        }
    }

    public static async humanClick(page: Page, selectorOrLocator: any) {
        const locator = typeof selectorOrLocator === 'string' ? page.locator(selectorOrLocator) : selectorOrLocator;
        await this.moveAndClick(page, locator);
    }

    // Allow extra time for Play Free to appear while the home page loads.
    public async login(page: Page) {
        console.log('Logging in with enhanced keystroke and mouse dynamics...')

        await page.goto('https://www.airlinemanager.com/');
        
        // If the network stays busy, continue waiting for the Play Free button.
        await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => console.log("The network is still busy. Continuing to the login screen."));

        const playFreeButton = page.getByRole('button', { name: 'PLAY FREE NOW' });
        // The first Log in button opens the form. The second submits it.
        const loginMenuButton = page.getByRole('button', { name: 'Log in' });
        const clickMessage = '[Login] The Play Free Now button received a click.';
        const logPlayFreeClick = (message: ConsoleMessage) => {
            if (message.text() === clickMessage) {
                console.log(clickMessage);
            }
        };

        page.on('console', logPlayFreeClick);
        try {
            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    await playFreeButton.evaluate((button, message) => {
                        button.addEventListener('click', () => console.log(message), {
                            capture: true,
                            once: true,
                        });
                    }, clickMessage, { timeout: 30000 });
                    await GeneralUtils.moveAndClick(page, playFreeButton, 30000);
                    await GeneralUtils.randomSleep(1000, 2000);
                    await loginMenuButton.waitFor({ state: 'visible', timeout: 15000 });
                    break;
                } catch (error) {
                    // Only reload if the first attempt timed out on the landing page.
                    if (attempt === 2 || !(error instanceof errors.TimeoutError) ||
                        !(await playFreeButton.isVisible()) || await loginMenuButton.isVisible()) {
                        throw error;
                    }
                    console.log('[Login] The login menu did not open. Reloading and trying once more.');
                    await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 });
                }
            }
        } finally {
            page.off('console', logPlayFreeClick);
        }

        await GeneralUtils.moveAndClick(page, loginMenuButton, 15000);
        await GeneralUtils.randomSleep(1000, 2000);

        // Type the email and password one character at a time, pausing between fields.
        const emailInput = page.locator('#lEmail');
        await GeneralUtils.moveAndClick(page, emailInput);
        await GeneralUtils.randomSleep(400, 800);
        await emailInput.pressSequentially(this.username, { delay: Math.floor(Math.random() * 80) + 40 });
        await GeneralUtils.randomSleep(500, 1200);
        
        const passwordInput = page.locator('#lPass');
        await GeneralUtils.moveAndClick(page, passwordInput);
        await GeneralUtils.randomSleep(400, 800);
        await passwordInput.pressSequentially(this.password, { delay: Math.floor(Math.random() * 80) + 40 });
        await GeneralUtils.randomSleep(1000, 2000); 

        const submitLoginButton = page.getByRole('button', { name: 'Log In', exact: true });
        await GeneralUtils.moveAndClick(page, submitLoginButton);
        
        console.log('Logged in successfully!');
    }
}
