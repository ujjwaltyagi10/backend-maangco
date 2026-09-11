import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import User from "../models/User.js";
import { trackEvent, identifyUser } from "../utils/mixpanel.js";

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
  console.warn("⚠️  Google OAuth not configured — GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET missing");
} else {
passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL || "/api/google/callback",
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails[0].value;

        let user = await User.findOne({ where: { email } });

        if (user) {
          // ✅ User exists — link Google if not already linked
          // but NEVER touch the provider field
          if (!user.google_id) {
            await user.update({ google_id: profile.id });
          }
          return done(null, user);
        }

        // ✅ Brand new user via Google — set provider: "google" only here
        user = await User.create({
          first_name: profile.name.givenName || email.split("@")[0],
          last_name: profile.name.familyName || "",
          email,
          google_id: profile.id,
          provider: "google",
          is_email_verified: true,
        });

        trackEvent("Sign Up Completed", user.id, { method: "google", email: user.email });
        identifyUser(user.id, { $email: user.email, $first_name: user.first_name, $last_name: user.last_name, signup_method: "google" });

        return done(null, user);
      } catch (error) {
        return done(error, null);
      }
    },
  ),
);
}
