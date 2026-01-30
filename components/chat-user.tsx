'use client';

import React from "react"

import { useRef, useState, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

type ShapeType = 'sphere' | 'cube' | 'torus' | 'spiral' | 'star' | 'wave' | 'helix';
type StateType = 'idle' | 'listening' | 'thinking' | 'responding';

interface ParticleSphereProps {
  shapeType: ShapeType;
  stateType: StateType;
  isTransitioning: boolean;
}

function ParticleSphere({ shapeType, stateType, isTransitioning }: ParticleSphereProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const particleCount = 5000;
  const baseRadius = 2.5;
  const timeRef = useRef(0);
  const transitionProgress = useRef(0);

  // Store original positions and target positions
  const originalPositionsRef = useRef<Float32Array | null>(null);
  const targetPositionsRef = useRef<Float32Array | null>(null);
  const sphericalCoordsRef = useRef<{theta: number; phi: number}[]>([]);

  const generateSpherePositions = () => {
    const positions = new Float32Array(particleCount * 3);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < particleCount; i++) {
      const y = 1 - (i / (particleCount - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;

      const x = Math.cos(theta) * radiusAtY;
      const z = Math.sin(theta) * radiusAtY;

      positions[i * 3] = x * baseRadius;
      positions[i * 3 + 1] = y * baseRadius;
      positions[i * 3 + 2] = z * baseRadius;
    }

    return positions;
  };

  const generateCubePositions = () => {
    const positions = new Float32Array(particleCount * 3);
    const size = baseRadius * 1.5;

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * size * 2;
      positions[i * 3 + 1] = (Math.random() - 0.5) * size * 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * size * 2;
    }

    return positions;
  };

  const generateTorusPositions = () => {
    const positions = new Float32Array(particleCount * 3);
    const majorRadius = baseRadius;
    const minorRadius = baseRadius * 0.5;

    for (let i = 0; i < particleCount; i++) {
      const u = (i / particleCount) * Math.PI * 2;
      const v = ((i * 17) % particleCount / particleCount) * Math.PI * 2;

      const x = (majorRadius + minorRadius * Math.cos(v)) * Math.cos(u);
      const y = minorRadius * Math.sin(v);
      const z = (majorRadius + minorRadius * Math.cos(v)) * Math.sin(u);

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
    }

    return positions;
  };

  const generateSpiralPositions = () => {
    const positions = new Float32Array(particleCount * 3);
    const turns = 5;

    for (let i = 0; i < particleCount; i++) {
      const t = i / particleCount;
      const angle = t * Math.PI * 2 * turns;
      const radius = t * baseRadius * 2;
      const height = (t - 0.5) * baseRadius * 3;

      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = height;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }

    return positions;
  };

  const generateHorizontalWavePositions = () => {
    const positions = new Float32Array(particleCount * 3);
    const gridSize = Math.ceil(Math.sqrt(particleCount));

    for (let i = 0; i < particleCount; i++) {
      const row = Math.floor(i / gridSize);
      const col = i % gridSize;
      
      // Horizontal wave pattern (left to right)
      const x = (col / gridSize - 0.5) * baseRadius * 3;
      const z = (row / gridSize - 0.5) * baseRadius * 2;
      const y = 0;
      
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
    }

    return positions;
  };

  const generateEllipsisPositions = () => {
    const positions = new Float32Array(particleCount * 3);
    const dotsCount = 3;
    const dotRadius = baseRadius * 0.35;
    const particlesPerDot = Math.floor(particleCount / dotsCount);
    const spacing = baseRadius * 1.3;

    for (let i = 0; i < particleCount; i++) {
      const dotIndex = Math.floor(i / particlesPerDot) % dotsCount;
      const indexInDot = i % particlesPerDot;
      
      // Create spherical dots using Fibonacci sphere
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      const y = 1 - (indexInDot / (particlesPerDot - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * indexInDot;
      
      const radialX = Math.cos(theta) * radiusAtY * dotRadius;
      const radialY = y * dotRadius;
      const radialZ = Math.sin(theta) * radiusAtY * dotRadius;
      
      // Position dots from left to right
      const dotPosX = (dotIndex - 1) * spacing;
      
      positions[i * 3] = radialX + dotPosX;
      positions[i * 3 + 1] = radialY;
      positions[i * 3 + 2] = radialZ;
    }

    return positions;
  };

  const [positions, colors] = useMemo(() => {
    const positions = generateSpherePositions();
    const colors = new Float32Array(particleCount * 3);
    const sphericalCoords: {theta: number; phi: number}[] = [];

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < particleCount; i++) {
      const y = 1 - (i / (particleCount - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      const phi = Math.acos(y);
      sphericalCoords.push({ theta: theta % (Math.PI * 2), phi });

      // Color gradient
      const color = new THREE.Color();
      const t = (y + 1) / 2;
      if (t < 0.33) {
        color.setHSL(0.5, 0.8, 0.6); // Cyan
      } else if (t < 0.66) {
        color.setHSL(0.83, 0.8, 0.6); // Magenta
      } else {
        color.setHSL(0.12, 0.8, 0.6); // Amber
      }
      
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    originalPositionsRef.current = new Float32Array(positions);
    sphericalCoordsRef.current = sphericalCoords;
    return [positions, colors];
  }, []);

  // Update target positions when shape changes
  useMemo(() => {
    if (shapeType === 'sphere') {
      targetPositionsRef.current = generateSpherePositions();
    } else if (shapeType === 'cube') {
      targetPositionsRef.current = generateCubePositions();
    } else if (shapeType === 'torus') {
      targetPositionsRef.current = generateTorusPositions();
    } else if (shapeType === 'spiral') {
      targetPositionsRef.current = generateSpiralPositions();
    } else if (shapeType === 'star') {
      targetPositionsRef.current = generateHorizontalWavePositions();
    } else if (shapeType === 'wave') {
      targetPositionsRef.current = generateHorizontalWavePositions();
    } else if (shapeType === 'helix') {
      targetPositionsRef.current = generateEllipsisPositions();
    }
    transitionProgress.current = 0;
  }, [shapeType]);

  useFrame(() => {
    if (!pointsRef.current || !originalPositionsRef.current || !targetPositionsRef.current) return;

    timeRef.current += 0.01;

    const geometry = pointsRef.current.geometry;
    const positionAttribute = geometry.attributes.position;

    // Smooth continuous transition without resetting
    if (isTransitioning && transitionProgress.current < 1) {
      transitionProgress.current += 0.015;
    }

    const progress = Math.min(transitionProgress.current, 1);
    const easeProgress = progress < 0.5 
      ? 2 * progress * progress 
      : -1 + (4 - 2 * progress) * progress; // Smooth ease-in-out

    // Update positions
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;

      // Always interpolate toward target, even if not explicitly transitioning
      const startX = originalPositionsRef.current[i3];
      const startY = originalPositionsRef.current[i3 + 1];
      const startZ = originalPositionsRef.current[i3 + 2];

      const endX = targetPositionsRef.current[i3];
      const endY = targetPositionsRef.current[i3 + 1];
      const endZ = targetPositionsRef.current[i3 + 2];

      let x = startX + (endX - startX) * easeProgress;
      let y = startY + (endY - startY) * easeProgress;
      let z = startZ + (endZ - startZ) * easeProgress;

      // Add motion based on state
      if (stateType === 'listening') {
        // Multiple horizontal wave layers (3 waves) - like water ripples
        const wave1 = Math.sin(x / baseRadius * 2 - timeRef.current * 4) * 0.5;
        const wave2 = Math.sin(x / baseRadius * 3 - timeRef.current * 5 + 1) * 0.3;
        const wave3 = Math.sin(x / baseRadius * 4 - timeRef.current * 3.5 + 2) * 0.2;
        y += wave1 + wave2 + wave3;
      } else if (stateType === 'thinking') {
        // Three dots bouncing animation - sequential left to right with very slow timing
        const particlesPerDot = Math.floor(particleCount / 3);
        const dotIndex = Math.floor(i / particlesPerDot) % 3;
        
        // Much slower bounce animation with longer delay between dots for better visibility
        const bounceSpeed = 1.2; // Very slow speed
        const bounceDelay = 1.8; // Much longer delay between dots
        const bounceTime = timeRef.current * bounceSpeed - dotIndex * bounceDelay;
        
        // Smooth bounce curve (accelerate down, decelerate up)
        const bouncePhase = bounceTime % (Math.PI * 2);
        const bounceHeight = Math.max(0, -Math.cos(bouncePhase) + 1) * 1.0;
        
        y += bounceHeight;
      } else if (stateType === 'responding') {
        // Subtle undulating motion
        const wave = Math.sin(timeRef.current * 1.8 + i * 0.001) * 0.08;
        y += wave;
      } else {
        // Idle state - gentle floating motion
        const idleWave = Math.sin(timeRef.current * 0.8 + i * 0.0005) * 0.04;
        y += idleWave;
      }

      positionAttribute.setXYZ(i, x, y, z);
    }

    // Smoothly update original positions as we progress
    if (progress >= 0.95) {
      originalPositionsRef.current = new Float32Array(targetPositionsRef.current);
    }

    positionAttribute.needsUpdate = true;

    // Rotation based on state - NO rotation for listening and thinking
    if (stateType === 'listening' || stateType === 'thinking') {
      // Keep horizontal - reset any rotation
      pointsRef.current.rotation.x = 0;
      pointsRef.current.rotation.y = 0;
      pointsRef.current.rotation.z = 0;
    } else if (stateType === 'responding') {
      pointsRef.current.rotation.y += 0.002;
      pointsRef.current.rotation.x = Math.sin(timeRef.current * 0.15) * 0.08;
    } else {
      // Idle state
      pointsRef.current.rotation.y += 0.001;
      pointsRef.current.rotation.x = Math.sin(timeRef.current * 0.1) * 0.05;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
        <bufferAttribute
          attach="attributes-color"
          args={[colors, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.04}
        vertexColors
        transparent
        opacity={0.8}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

export function ChatInterface() {
  const [inputText, setInputText] = useState('');
  const [shapeType, setShapeType] = useState<ShapeType>('sphere');
  const [stateType, setStateType] = useState<StateType>('idle');
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [aiResponse, setAiResponse] = useState<string>('');
  const [chatHistory, setChatHistory] = useState<Array<{user: string; ai: string}>>([]);
  const [sessionId, setSessionId] = useState<string>('');
  const [error, setError] = useState<string>('');

  // Get API base URL from environment or default to localhost
  const getApiBaseUrl = () => {
    if (typeof window !== 'undefined') {
      return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
    }
    return 'http://localhost:8080';
  };

  // Fetch current session ID on component mount
  React.useEffect(() => {
    const fetchSession = async () => {
      try {
        const apiUrl = getApiBaseUrl();
        const response = await fetch(`${apiUrl}/api/v1/session`);
        if (response.ok) {
          const data = await response.json();
          setSessionId(data.sessionId || '');
        } else {
          console.warn('No active session found');
        }
      } catch (err) {
        console.error('Error fetching session:', err);
        setError('No se pudo obtener la sesión activa');
      }
    };
    
    fetchSession();
  }, []);

  // Determine shape based on AI response content
  const getShapeForResponse = (response: string): ShapeType => {
    const lowerResponse = response.toLowerCase();
    
    if (lowerResponse.includes('reunión') || lowerResponse.includes('tema')) {
      return 'torus';
    } else if (lowerResponse.includes('participante') || lowerResponse.includes('persona')) {
      return 'cube';
    } else if (lowerResponse.includes('decisión') || lowerResponse.includes('acuerdo')) {
      return 'spiral';
    } else if (lowerResponse.includes('acción') || lowerResponse.includes('tarea')) {
      return 'helix';
    } else {
      return 'wave';
    }
  };

  // Call backend API for AI response
  const getAIResponse = async (userInput: string): Promise<{ response: string; shape: ShapeType }> => {
    try {
      const apiUrl = getApiBaseUrl();
      const response = await fetch(`${apiUrl}/api/v1/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sessionId: sessionId,
          question: userInput
        })
      });

      if (!response.ok) {
        throw new Error(`Error ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      
      // Use only 'response', remove fallback
      if (data.response === undefined) {
        console.error('Error: Respuesta es undefined');
        return {
          response: 'Lo siento, no pude procesar tu pregunta.',
          shape: 'sphere'
        };
      }

      const shape = getShapeForResponse(data.response);

      return { response: data.response, shape };
    } catch (err) {
      console.error('Error calling AI API:', err);
      return { 
        response: 'Lo siento, hubo un error al procesar tu solicitud. Por favor, intenta nuevamente.', 
        shape: 'sphere' 
      };
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setInputText(value);

    // Change to wave shape when user is typing
    if (value.length > 0 && stateType !== 'listening') {
      setStateType('listening');
      setShapeType('wave');
      setIsTransitioning(true);
    } else if (value.length === 0 && stateType === 'listening') {
      setStateType('idle');
      setShapeType('sphere');
      setIsTransitioning(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!inputText.trim()) return;
    if (!sessionId) {
      setError('No hay sesión activa. Por favor, inicia una transcripción primero.');
      return;
    }

    const userMessage = inputText;
    setInputText('');
    setError('');

    // Change to thinking state with ellipsis shape
    setStateType('thinking');
    setShapeType('helix');
    setIsTransitioning(true);

    // Call backend API
    const { response, shape } = await getAIResponse(userMessage);
    
    // Update chat history
    setChatHistory(prev => [...prev, { user: userMessage, ai: response }]);
    setAiResponse(response);
    
    // Change to response shape
    setStateType('responding');
    setShapeType(shape);
    setIsTransitioning(true);

    // After showing response, return to idle
    setTimeout(() => {
      setTimeout(() => {
        setStateType('idle');
        setShapeType('sphere');
        setIsTransitioning(true);
      }, 3000);
    }, 1000);
  };

  return (
    <div className="relative w-full h-screen bg-background">
      <Canvas
        camera={{ position: [0, 0, 8], fov: 60, up: [0, 1, 0] }}
        gl={{ antialias: true, alpha: true }}
      >
        <color attach="background" args={['#0a0a0a']} />
        
        {/* Lighting */}
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} intensity={1} />
        <pointLight position={[-10, -10, -10]} intensity={0.5} color="#00d9ff" />
        
        {/* Particle Sphere Visualization */}
        <ParticleSphere shapeType={shapeType} stateType={stateType} isTransitioning={isTransitioning} />
      </Canvas>

      {/* State indicator */}
      <div className="absolute top-8 left-1/2 -translate-x-1/2 z-10">
        <div className="bg-card/80 backdrop-blur-sm px-6 py-3 rounded-full border border-border">
          <p className="text-sm text-foreground font-medium">
            {stateType === 'listening' && 'Escuchando...'}
            {stateType === 'thinking' && 'Pensando...'}
            {stateType === 'responding' && 'Respondiendo...'}
            {stateType === 'idle' && (sessionId ? 'Listo para ayudarte' : 'Sin sesión activa')}
          </p>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-10 w-full max-w-xl px-4">
          <div className="bg-destructive/90 backdrop-blur-sm p-4 rounded-lg border border-destructive shadow-lg">
            <p className="text-destructive-foreground leading-relaxed">{error}</p>
          </div>
        </div>
      )}

      {/* AI Response */}
      {aiResponse && stateType === 'responding' && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 z-10 w-full max-w-xl px-4">
          <div className="bg-card/90 backdrop-blur-sm p-4 rounded-lg border border-border shadow-lg">
            <p className="text-foreground leading-relaxed">{aiResponse}</p>
          </div>
        </div>
      )}

      {/* Chat history */}
      {chatHistory.length > 0 && stateType === 'idle' && (
        <div className="absolute top-8 right-8 z-10 w-80 max-h-96 overflow-y-auto">
          <div className="space-y-3">
            {chatHistory.slice(-3).map((chat, index) => (
              <div key={index} className="space-y-2">
                <div className="bg-primary/20 backdrop-blur-sm p-3 rounded-lg border border-primary/30">
                  <p className="text-xs text-muted-foreground mb-1">Tú:</p>
                  <p className="text-sm text-foreground">{chat.user}</p>
                </div>
                <div className="bg-card/80 backdrop-blur-sm p-3 rounded-lg border border-border">
                  <p className="text-xs text-muted-foreground mb-1">IA:</p>
                  <p className="text-sm text-foreground">{chat.ai}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Text input overlay */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 w-full max-w-md px-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            type="text"
            placeholder="Escribe tu pregunta..."
            value={inputText}
            onChange={handleInputChange}
            disabled={stateType === 'thinking' || stateType === 'responding'}
            className="bg-card/80 backdrop-blur-sm border-border disabled:opacity-50"
          />
          <Button 
            type="submit" 
            className="shrink-0"
            disabled={stateType === 'thinking' || stateType === 'responding' || !inputText.trim() || !sessionId}
          >
            Enviar
          </Button>
        </form>
      </div>
    </div>
  );
}
