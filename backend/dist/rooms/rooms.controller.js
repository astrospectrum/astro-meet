"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RoomsController = void 0;
const common_1 = require("@nestjs/common");
const throttler_1 = require("@nestjs/throttler");
const auth_guard_1 = require("../auth/auth.guard");
const rooms_service_1 = require("./rooms.service");
const signaling_gateway_1 = require("./signaling.gateway");
let RoomsController = class RoomsController {
    roomsService;
    gateway;
    constructor(roomsService, gateway) {
        this.roomsService = roomsService;
        this.gateway = gateway;
    }
    createCall(req) {
        return this.roomsService.createCall(req.user);
    }
    createBroadcast(req, body) {
        return this.roomsService.createBroadcast(req.user, body?.title);
    }
    listBroadcasts(limit, offset) {
        return this.roomsService.listBroadcasts(limit, offset);
    }
    async live(code) {
        return { live: await this.roomsService.isLive(code) };
    }
    presence(code, body) {
        return this.roomsService.signedPresence(code, body);
    }
    joinRoom(code, req, callHostKey) {
        return this.roomsService.joinRoom(code, req.user, callHostKey);
    }
    async endRoom(code, req, callHostKey) {
        const result = await this.roomsService.endRoom(code, req.user, callHostKey);
        this.gateway.end(code.trim().toLowerCase());
        return result;
    }
};
exports.RoomsController = RoomsController;
__decorate([
    (0, common_1.Post)('call'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    (0, throttler_1.Throttle)({ default: { limit: 15, ttl: 60000 } }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], RoomsController.prototype, "createCall", null);
__decorate([
    (0, common_1.Post)('broadcast'),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    (0, throttler_1.Throttle)({ default: { limit: 15, ttl: 60000 } }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], RoomsController.prototype, "createBroadcast", null);
__decorate([
    (0, common_1.Get)('broadcasts'),
    __param(0, (0, common_1.Query)('limit')),
    __param(1, (0, common_1.Query)('offset')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], RoomsController.prototype, "listBroadcasts", null);
__decorate([
    (0, common_1.Get)(':code/live'),
    __param(0, (0, common_1.Param)('code')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], RoomsController.prototype, "live", null);
__decorate([
    (0, common_1.Post)(':code/presence'),
    (0, common_1.HttpCode)(200),
    (0, throttler_1.Throttle)({ default: { limit: 600, ttl: 60000 } }),
    __param(0, (0, common_1.Param)('code')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], RoomsController.prototype, "presence", null);
__decorate([
    (0, common_1.Post)(':code/join'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(auth_guard_1.OptionalAuthGuard),
    (0, throttler_1.Throttle)({ default: { limit: 30, ttl: 60000 } }),
    __param(0, (0, common_1.Param)('code')),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Body)('callHostKey')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], RoomsController.prototype, "joinRoom", null);
__decorate([
    (0, common_1.Post)(':code/end'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard),
    __param(0, (0, common_1.Param)('code')),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Body)('callHostKey')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], RoomsController.prototype, "endRoom", null);
exports.RoomsController = RoomsController = __decorate([
    (0, common_1.Controller)('rooms'),
    __metadata("design:paramtypes", [rooms_service_1.RoomsService, signaling_gateway_1.SignalingGateway])
], RoomsController);
//# sourceMappingURL=rooms.controller.js.map