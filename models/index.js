import User from "./User.js";
import Subscription from "./Subscription.js";
import UserProgress from "./UserProgress.js";
import RoadmapWeek from "./RoadmapWeek.js";
import RoadmapDay from "./RoadmapDay.js";
import PaymentEvent from "./PaymentEvent.js";
import CareerRole from "./CareerRole.js";
import JobApplication from "./JobApplication.js";
import Coupon from "./Coupon.js";
import CouponRedemption from "./CouponRedemption.js";
import UserDiscount from "./UserDiscount.js";
import Campaign from "./Campaign.js";
import RazorpayPlanCache from "./RazorpayPlanCache.js";

// User <-> Subscription (one-to-many — users can have subscription history)
User.hasMany(Subscription, { foreignKey: "userId", as: "subscriptions", onDelete: "CASCADE", onUpdate: "CASCADE" });
Subscription.belongsTo(User, { foreignKey: "userId", as: "user", onDelete: "CASCADE", onUpdate: "CASCADE" });

// User <-> UserProgress (one-to-many)
User.hasMany(UserProgress, { foreignKey: "userId", as: "progress", onDelete: "CASCADE" });
UserProgress.belongsTo(User, { foreignKey: "userId", as: "user" });

// Subscription <-> PaymentEvent (one-to-many)
Subscription.hasMany(PaymentEvent, { foreignKey: "subscriptionId", as: "payments", onDelete: "CASCADE" });
PaymentEvent.belongsTo(Subscription, { foreignKey: "subscriptionId", as: "subscription" });

// User <-> PaymentEvent (one-to-many)
User.hasMany(PaymentEvent, { foreignKey: "userId", as: "payments", onDelete: "CASCADE" });
PaymentEvent.belongsTo(User, { foreignKey: "userId", as: "user" });

// RoadmapWeek <-> RoadmapDay
RoadmapWeek.hasMany(RoadmapDay, { foreignKey: "weekId", as: "days" });
RoadmapDay.belongsTo(RoadmapWeek, { foreignKey: "weekId", as: "week" });

// User <-> CareerRole (one-to-many — who posted a given role)
User.hasMany(CareerRole, { foreignKey: "createdBy", as: "careerRoles" });
CareerRole.belongsTo(User, { foreignKey: "createdBy", as: "creator" });

// CareerRole <-> JobApplication (one-to-many)
CareerRole.hasMany(JobApplication, { foreignKey: "careerRoleId", as: "applications", onDelete: "CASCADE" });
JobApplication.belongsTo(CareerRole, { foreignKey: "careerRoleId", as: "role" });

// Coupon <-> CouponRedemption (one-to-many)
Coupon.hasMany(CouponRedemption, { foreignKey: "couponId", as: "redemptions", onDelete: "CASCADE" });
CouponRedemption.belongsTo(Coupon, { foreignKey: "couponId", as: "coupon" });

// User <-> CouponRedemption (one-to-many)
User.hasMany(CouponRedemption, { foreignKey: "userId", as: "couponRedemptions", onDelete: "CASCADE" });
CouponRedemption.belongsTo(User, { foreignKey: "userId", as: "user" });

// Subscription <-> CouponRedemption (one-to-many)
Subscription.hasMany(CouponRedemption, { foreignKey: "subscriptionId", as: "couponRedemptions" });
CouponRedemption.belongsTo(Subscription, { foreignKey: "subscriptionId", as: "subscription" });

// User <-> UserDiscount (one-to-many — grants received)
User.hasMany(UserDiscount, { foreignKey: "userId", as: "discounts", onDelete: "CASCADE" });
UserDiscount.belongsTo(User, { foreignKey: "userId", as: "user" });

export {
  User,
  Subscription,
  UserProgress,
  PaymentEvent,
  RoadmapWeek,
  RoadmapDay,
  CareerRole,
  JobApplication,
  Coupon,
  CouponRedemption,
  UserDiscount,
  Campaign,
  RazorpayPlanCache,
};
