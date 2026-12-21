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
Object.defineProperty(exports, "__esModule", { value: true });
exports.SignalingGateway = void 0;
const common_1 = require("@nestjs/common");
const socket_io_1 = require("socket.io");
const rooms_service_1 = require("./rooms.service");
const gateway = require('../../../signal/rooms.js');
let SignalingGateway = class SignalingGateway {
    rooms;
    io;
    constructor(rooms) {
        this.rooms = rooms;
    }
    attach(server, origin) {
        this.io = new socket_io_1.Server(server, { path: '/signal', cors: { origin, credentials: true } });
        gateway.attach(this.io, this.rooms);
    }
    end(code) {
        if (this.io)
            gateway.end(this.io, code);
    }
    onModuleDestroy() {
        this.io?.disconnectSockets(true);
    }
};
exports.SignalingGateway = SignalingGateway;
exports.SignalingGateway = SignalingGateway = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [rooms_service_1.RoomsService])
], SignalingGateway);
//# sourceMappingURL=signaling.gateway.js.map