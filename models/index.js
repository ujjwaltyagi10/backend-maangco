import User from "./User.js";
import Subscription from "./Subscription.js";
import UserProgress from "./UserProgress.js";
import RoadmapWeek from "./RoadmapWeek.js";
import RoadmapDay from "./RoadmapDay.js";

// User <-> Subscription (one-to-one)
User.hasOne(Subscription, { foreignKey: "userId", as: "subscription", onDelete: "CASCADE", onUpdate: "CASCADE" });
Subscription.belongsTo(User, { foreignKey: "userId", as: "user", onDelete: "CASCADE", onUpdate: "CASCADE" });

// User <-> UserProgress (one-to-many)
User.hasMany(UserProgress, { foreignKey: "userId", as: "progress", onDelete: "CASCADE" });
UserProgress.belongsTo(User, { foreignKey: "userId", as: "user" });

// RoadmapWeek <-> RoadmapDay
RoadmapWeek.hasMany(RoadmapDay, { foreignKey: "weekId", as: "days" });
RoadmapDay.belongsTo(RoadmapWeek, { foreignKey: "weekId", as: "week" });

export {
  User,
  Subscription,
  UserProgress,
  RoadmapWeek,
  RoadmapDay,
};
