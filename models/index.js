import User from "./User.js";
import Subscription from "./Subscription.js";


// User <-> Subscription (one-to-one)
User.hasOne(Subscription, { foreignKey: "userId", as: "subscription", onDelete: "CASCADE", onUpdate: "CASCADE" });
Subscription.belongsTo(User, { foreignKey: "userId", as: "user", onDelete: "CASCADE", onUpdate: "CASCADE" });

export {
  User,
  Subscription,
};