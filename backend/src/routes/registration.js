import { parseMobile, parseNewPassword } from "../http/account-input.js";
import { parseCurrency, parseEmail, parseText, requireObject } from "../http/validate.js";
import { registerUser } from '../services/registration.js';

export function registerRegistrationRoutes(router, db) {
    // FR-6 Body: name, email, mobile, password, optional currency (default INR),
    // any "role" in the body is ignored: nobody can register as an administrator

    router.add('POST', '/auth/register', async ({ body }) => {
        const input = requireObject(body);
        const { user, wallet } = await registerUser(db, {
            name: parseText(input, 'name', { max: 100 }),
            email: parseEmail(input),
            mobile: parseMobile(input),
            password: parseNewPassword(input),
            currency: input.currency === undefined ? 'INR' : parseCurrency(input),
        });
        return {
            status: 201,
            body: {
                user, 
                wallet,
                // FR-6.1: show to the user in the app after registering
                acknowledgement: {
                    account_number: wallet.account_number,
                    message: `Registration complete. Your account number is ${wallet.account_number}. Use it to log in.`,
                },
            },
        };
    });
}
