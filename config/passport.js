import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import User from "../models/User.js";

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: "/api/google/callback",
    },

    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails[0].value;

        let user = await User.findOne({
          where: { email },
        });

        // if (user) {
        //   return done(null, user);
        // }
        if (user) {
          // User exists but Google not linked yet

          if (!user.google_id) {
            user.google_id = profile.id;

            await user.save();
          }

          return done(null, user);
        }

        user = await User.create({
          first_name: profile.name.givenName,
          last_name: profile.name.familyName,
          email,
          google_id: profile.id,
          provider: "google",
          is_email_verified: true,
        });

        return done(null, user);
      } catch (error) {
        done(error, null);
      }
    },
  ),
);
