import User from "./User.js";
import Subscription from "./Subscription.js";
import UserProgress from "./UserProgress.js";

// User <-> Subscription (one-to-one)
User.hasOne(Subscription, { foreignKey: "userId", as: "subscription", onDelete: "CASCADE", onUpdate: "CASCADE" });
Subscription.belongsTo(User, { foreignKey: "userId", as: "user", onDelete: "CASCADE", onUpdate: "CASCADE" });

// User <-> UserProgress (one-to-many)
User.hasMany(UserProgress, { foreignKey: "userId", as: "progress", onDelete: "CASCADE" });
UserProgress.belongsTo(User, { foreignKey: "userId", as: "user" });

export {
  User,
  Subscription,
  UserProgress,
};
